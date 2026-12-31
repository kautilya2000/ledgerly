import { create } from 'zustand';

import { RECENT_TRANSACTIONS_LIMIT } from '@/constants/config';
import { domainForInsert } from '@/domain/merchants';
import { getRate } from '@/services/fx';
import { fetchPeriodSummary } from '@/services/analytics';
import {
  createTransaction,
  listTransactions,
  restoreTransaction,
  softDeleteTransaction,
  updateTransaction,
  type LedgerScope,
} from '@/services/transactions';
import type { PeriodSummary, Transaction, TransactionDraft } from '@/types/domain';
import { currentMonthRange } from '@/utils/date';

import { resolveCategoryId } from './categoryStore';
import { useSessionStore } from './sessionStore';

export function scopeKey(scope: LedgerScope | null): string {
  if (!scope) return 'none';
  return scope.kind === 'personal' ? `p:${scope.userId}` : `h:${scope.householdId}`;
}

interface LedgerState {
  /** Bumped on every change (local or realtime) so screens with their own queries refetch. */
  version: number;
  scope: LedgerScope | null;
  recent: Transaction[];
  summary: PeriodSummary | null;
  /** First day of the month `summary` covers. */
  month: string | null;
  loading: boolean;
  error: string | null;

  load: (scope: LedgerScope) => Promise<void>;
  refresh: () => Promise<void>;
  invalidate: () => void;
  /**
   * Reload if the totals are for a month that has ended. Called whenever the
   * app comes to the front: it can stay in memory for days.
   */
  refreshIfNewMonth: () => void;
  /**
   * Create or update an entry. `currency` is the entry's own currency (the
   * author's country currency; unchanged on edit). When shared with a household
   * in another currency, the day's exchange rate is fetched and stored.
   */
  save: (
    draft: TransactionDraft,
    context: { household: { id: string; currency: string } | null; currency: string; editingId?: string },
  ) => Promise<Transaction>;
  remove: (id: string) => Promise<Transaction | undefined>;
  restore: (tx: Transaction) => Promise<void>;
  reset: () => void;
}

let loadSeq = 0;

export const useLedgerStore = create<LedgerState>((set, get) => ({
  version: 0,
  scope: null,
  recent: [],
  summary: null,
  month: null,
  loading: false,
  error: null,

  load: async (scope) => {
    const changed = scopeKey(scope) !== scopeKey(get().scope);
    const seq = ++loadSeq;
    // Clear stale rows when switching Personal ↔ Family so totals never mix.
    set({ scope, loading: true, error: null, ...(changed ? { recent: [], summary: null, month: null } : null) });
    try {
      const range = currentMonthRange();
      const householdId = scope.kind === 'household' ? scope.householdId : null;
      const [recent, summary] = await Promise.all([
        listTransactions(scope, { limit: RECENT_TRANSACTIONS_LIMIT }),
        fetchPeriodSummary(range, householdId),
      ]);
      if (seq === loadSeq) set({ recent, summary, month: range.start });
    } catch (error) {
      if (seq === loadSeq) set({ error: error instanceof Error ? error.message : 'Could not load transactions' });
    } finally {
      if (seq === loadSeq) set({ loading: false });
    }
  },

  refresh: async () => {
    const { scope } = get();
    if (scope) await get().load(scope);
  },

  invalidate: () => {
    set((s) => ({ version: s.version + 1 }));
    void get().refresh();
  },

  refreshIfNewMonth: () => {
    const { scope, month } = get();
    if (scope && month !== currentMonthRange().start) get().invalidate();
  },

  save: async (draft, { household, currency, editingId }) => {
    const userId = useSessionStore.getState().user?.id;
    if (!userId) throw new Error('Not signed in');
    const categoryId = await resolveCategoryId(draft.categorySlug, draft.type);
    const isDebit = draft.type === 'debit';
    const merchant = isDebit ? draft.merchant?.trim() || null : null;

    const shared = draft.shareWithHousehold && household !== null;
    const fxRate = shared && household.currency !== currency ? (await getRate(currency, household.currency, draft.transactionDate)).rate : null;

    const row = {
      type: draft.type,
      amount: draft.amount,
      category_id: categoryId,
      merchant,
      merchant_domain: isDebit ? (draft.merchantDomain ?? domainForInsert(merchant)) : null,
      source: isDebit ? null : draft.source?.trim() || null,
      payment_method: isDebit ? draft.paymentMethod : null,
      notes: draft.notes?.trim() || null,
      transaction_date: draft.transactionDate,
      household_id: shared ? household.id : null,
      fx_rate: fxRate,
    };

    const saved = editingId
      ? await updateTransaction(editingId, row)
      : await createTransaction({
          ...row,
          user_id: userId,
          currency,
          created_via: draft.createdVia,
          voice_transcript: draft.voiceTranscript ?? null,
          parse_confidence: draft.parseConfidence ?? null,
          client_ref: draft.clientRef ?? null,
        });
    get().invalidate();
    return saved;
  },

  remove: async (id) => {
    const previous = get().recent;
    const tx = previous.find((t) => t.id === id);
    set({ recent: previous.filter((t) => t.id !== id) });
    try {
      await softDeleteTransaction(id);
      get().invalidate();
      return tx;
    } catch (error) {
      set({ recent: previous });
      throw error;
    }
  },

  restore: async (tx) => {
    await restoreTransaction(tx.id);
    get().invalidate();
  },

  reset: () => set({ scope: null, recent: [], summary: null, month: null, error: null, loading: false }),
}));
