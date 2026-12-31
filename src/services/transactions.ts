import { supabase } from '@/lib/supabase';
import type { TablesInsert, TablesUpdate, TransactionType } from '@/types/database';
import type { DateRange, Transaction } from '@/types/domain';
import { roundMoney } from '@/utils/currency';

import { toAppError } from './errors';

/** Which ledger rows a query covers. */
export type LedgerScope = { kind: 'personal'; userId: string } | { kind: 'household'; householdId: string };

const TX_SELECT = '*, category:categories(id, slug, name, icon, color, type), author:profiles(id, full_name)' as const;

function normalize(row: unknown): Transaction {
  const t = row as Transaction;
  return {
    ...t,
    amount: Number(t.amount),
    parse_confidence: t.parse_confidence == null ? null : Number(t.parse_confidence),
    fx_rate: t.fx_rate == null ? null : Number(t.fx_rate),
    household_amount: t.household_amount == null ? null : Number(t.household_amount),
  };
}

export interface ListOptions {
  limit?: number;
  range?: DateRange;
  type?: TransactionType;
  /** Matches merchant, source or notes (case-insensitive). */
  search?: string;
  /** Keyset pagination: rows strictly older than this one. */
  after?: Pick<Transaction, 'transaction_date' | 'created_at'>;
}

/** Newest first (by transaction date, then entry time). */
export async function listTransactions(scope: LedgerScope, options: ListOptions = {}): Promise<Transaction[]> {
  let query = supabase.from('transactions').select(TX_SELECT).is('deleted_at', null);

  query = scope.kind === 'personal' ? query.eq('user_id', scope.userId) : query.eq('household_id', scope.householdId);
  if (options.range)
    query = query.gte('transaction_date', options.range.start).lte('transaction_date', options.range.end);
  if (options.type) query = query.eq('type', options.type);

  const search = options.search?.trim().replace(/[%_,()]/g, ' ');
  if (search) query = query.or(`merchant.ilike.%${search}%,source.ilike.%${search}%,notes.ilike.%${search}%`);

  if (options.after) {
    const { transaction_date: d, created_at: c } = options.after;
    // Quoted: timestamps contain ':' and '+', which PostgREST's or() grammar treats specially.
    query = query.or(`transaction_date.lt.${d},and(transaction_date.eq.${d},created_at.lt."${c}")`);
  }

  const { data, error } = await query
    .order('transaction_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(options.limit ?? 50);
  if (error) throw toAppError(error);
  return (data ?? []).map(normalize);
}

export async function getTransaction(id: string): Promise<Transaction | null> {
  const { data, error } = await supabase.from('transactions').select(TX_SELECT).eq('id', id).maybeSingle();
  if (error) throw toAppError(error);
  return data ? normalize(data) : null;
}

export async function createTransaction(row: TablesInsert<'transactions'>): Promise<Transaction> {
  const { data, error } = await supabase
    .from('transactions')
    .insert({ ...row, amount: roundMoney(row.amount) })
    .select(TX_SELECT)
    .single();
  if (error) {
    // Same client_ref already saved (replayed Siri request, double tap): return that row.
    if (error.code === '23505' && row.client_ref && row.user_id) {
      const existing = await supabase
        .from('transactions')
        .select(TX_SELECT)
        .eq('user_id', row.user_id)
        .eq('client_ref', row.client_ref)
        .maybeSingle();
      if (existing.data) return normalize(existing.data);
    }
    throw toAppError(error);
  }
  return normalize(data);
}

export async function updateTransaction(id: string, patch: TablesUpdate<'transactions'>): Promise<Transaction> {
  const body = patch.amount === undefined ? patch : { ...patch, amount: roundMoney(patch.amount) };
  const { data, error } = await supabase.from('transactions').update(body).eq('id', id).select(TX_SELECT).single();
  if (error) throw toAppError(error);
  return normalize(data);
}

/** Soft delete so a swipe-delete can be undone. */
export async function softDeleteTransaction(id: string): Promise<void> {
  const deleted_at = new Date().toISOString();
  const { error } = await supabase.from('transactions').update({ deleted_at }).eq('id', id);
  if (!error) return;
  // Still shared with a household the user has left: the update policy only
  // allows it once it's unlinked from there (as in clearMyExpenses).
  if (error.code === '42501') {
    const unlinked = await supabase.from('transactions').update({ deleted_at, household_id: null }).eq('id', id);
    if (!unlinked.error) return;
  }
  throw toAppError(error);
}

export async function restoreTransaction(id: string): Promise<void> {
  const { error } = await supabase.from('transactions').update({ deleted_at: null }).eq('id', id);
  if (error) throw toAppError(error);
}

export type ClearPeriod = 'month' | 'all';

/**
 * Profile → Clear expenses. Soft-deletes every entry the user logged (expenses and income),
 * this month or all time, as one batch stamped with the same `deleted_at`, so
 * [undoClearExpenses] can bring the whole batch back. RLS
 * limits it to the user's own rows (never family members' entries).
 *
 * Two statements because of the update policy's WITH CHECK: entries still
 * shared with a household the user has left would make a single bulk update
 * fail as a whole. Those are unlinked from that household while being cleared
 * (tests/schema.test.mjs covers both cases).
 */
export async function clearMyExpenses(
  userId: string,
  period: ClearPeriod,
  range: DateRange | null,
): Promise<{ count: number; batch: string }> {
  const batch = new Date().toISOString();
  const { data: memberRows, error: memberError } = await supabase
    .from('household_members')
    .select('household_id')
    .eq('user_id', userId);
  if (memberError) throw toAppError(memberError);
  const memberships = (memberRows ?? []).map((r) => r.household_id);
  const inMemberships = `(${memberships.join(',')})`;
  const from = period === 'month' && range ? range.start : null;
  const to = period === 'month' && range ? range.end : null;

  // 1) Personal entries and entries shared with households the user is still in.
  let current = supabase
    .from('transactions')
    .update({ deleted_at: batch }, { count: 'exact' })
    .eq('user_id', userId)
    .is('deleted_at', null);
  if (from && to) current = current.gte('transaction_date', from).lte('transaction_date', to);
  current =
    memberships.length > 0
      ? current.or(`household_id.is.null,household_id.in.${inMemberships}`)
      : current.is('household_id', null);
  const first = await current;
  if (first.error) throw toAppError(first.error);

  // 2) Entries still shared with a household the user has left: unlink while clearing.
  let left = supabase
    .from('transactions')
    .update({ deleted_at: batch, household_id: null }, { count: 'exact' })
    .eq('user_id', userId)
    .is('deleted_at', null)
    .not('household_id', 'is', null);
  if (from && to) left = left.gte('transaction_date', from).lte('transaction_date', to);
  if (memberships.length > 0) left = left.not('household_id', 'in', inMemberships);
  const second = await left;
  if (second.error) {
    // All-or-nothing: put back what step 1 cleared so the user never loses
    // entries without an Undo. (Step 2 could also be rejected by the category
    // trigger for a household-only custom category; the app doesn't create
    // those today, but the rollback covers it.)
    await undoClearExpenses(userId, batch).catch(() => undefined);
    throw toAppError(second.error);
  }

  return { count: (first.count ?? 0) + (second.count ?? 0), batch };
}

/** Undo [clearMyExpenses]: restore every entry stamped with that batch. */
export async function undoClearExpenses(userId: string, batch: string): Promise<number> {
  const { error, count } = await supabase
    .from('transactions')
    .update({ deleted_at: null }, { count: 'exact' })
    .eq('user_id', userId)
    .eq('deleted_at', batch);
  if (error) throw toAppError(error);
  return count ?? 0;
}

/** Distinct recent merchants/sources, for entry-form suggestions. */
export async function recentCounterparties(userId: string, type: TransactionType, limit = 12): Promise<string[]> {
  const column = type === 'debit' ? 'merchant' : 'source';
  const { data, error } = await supabase
    .from('transactions')
    .select('merchant, source')
    .eq('user_id', userId)
    .eq('type', type)
    .is('deleted_at', null)
    .not(column, 'is', null)
    .order('created_at', { ascending: false })
    .limit(60);
  if (error) throw toAppError(error);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const row of data ?? []) {
    const value = (type === 'debit' ? row.merchant : row.source)?.trim();
    if (!value || seen.has(value.toLowerCase())) continue;
    seen.add(value.toLowerCase());
    out.push(value);
    if (out.length >= limit) break;
  }
  return out;
}
