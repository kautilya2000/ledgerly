import { supabase } from '@/lib/supabase';
import type { TransactionType } from '@/types/database';
import type { CategoryBreakdownRow, DateRange, PeriodSummary } from '@/types/domain';

import { toAppError } from './errors';

// PostgREST returns numeric columns as JSON numbers, but be defensive about strings.
const num = (v: unknown) => (v == null ? 0 : Number(v));

export async function fetchPeriodSummary(range: DateRange, householdId: string | null): Promise<PeriodSummary> {
  const { data, error } = await supabase.rpc('get_period_summary', {
    p_start: range.start,
    p_end: range.end,
    p_household_id: householdId,
  });
  if (error) throw toAppError(error);
  const row = data?.[0];
  return {
    openingBalance: num(row?.opening_balance),
    totalCredit: num(row?.total_credit),
    totalDebit: num(row?.total_debit),
    netSavings: num(row?.net_savings),
    closingBalance: num(row?.closing_balance),
    savingsRate: num(row?.savings_rate),
    transactionCount: num(row?.transaction_count),
  };
}

export async function fetchCategoryBreakdown(
  range: DateRange,
  householdId: string | null,
  type: TransactionType = 'debit',
): Promise<CategoryBreakdownRow[]> {
  const { data, error } = await supabase.rpc('get_category_breakdown', {
    p_start: range.start,
    p_end: range.end,
    p_household_id: householdId,
    p_type: type,
  });
  if (error) throw toAppError(error);
  return (data ?? []).map((r) => ({
    categoryId: r.category_id,
    slug: r.slug,
    name: r.name,
    icon: r.icon,
    color: r.color,
    total: num(r.total),
    percentage: num(r.percentage),
    count: num(r.tx_count),
  }));
}

export interface TrendPoint {
  /** YYYY-MM-01 */
  month: string;
  credit: number;
  debit: number;
}

export async function fetchMonthlyTrend(months: number, householdId: string | null): Promise<TrendPoint[]> {
  const { data, error } = await supabase.rpc('get_monthly_trend', { p_months: months, p_household_id: householdId });
  if (error) throw toAppError(error);
  return (data ?? []).map((r) => ({ month: r.month, credit: num(r.total_credit), debit: num(r.total_debit) }));
}

export interface TopMerchant {
  merchant: string;
  domain: string | null;
  categorySlug: string;
  total: number;
  count: number;
}

export async function fetchTopMerchants(range: DateRange, householdId: string | null, limit = 5): Promise<TopMerchant[]> {
  const { data, error } = await supabase.rpc('get_top_merchants', {
    p_start: range.start,
    p_end: range.end,
    p_household_id: householdId,
    p_limit: limit,
  });
  if (error) throw toAppError(error);
  return (data ?? []).map((r) => ({
    merchant: r.merchant,
    domain: r.merchant_domain,
    categorySlug: r.category_slug,
    total: num(r.total),
    count: num(r.tx_count),
  }));
}
