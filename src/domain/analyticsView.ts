import type { TopMerchant, TrendPoint } from '@/services/analytics';
import type { CategoryBreakdownRow, DateRange, PeriodSummary } from '@/types/domain';

/** What Analytics is showing: which ledger, which month, and this particular attempt to load them. */
export interface AnalyticsRequest {
  ledger: string;
  range: DateRange;
  id: string;
}

/** The last figures that arrived, with the ledger and month they cover. */
export interface LoadedAnalytics {
  ledger: string;
  range: DateRange;
  summary: PeriodSummary;
  breakdown: CategoryBreakdownRow[];
  trend: TrendPoint[];
  topMerchants: TopMerchant[];
}

/** The last attempt that finished, and why it failed if it did. */
export interface SettledRequest {
  id: string;
  error: string | null;
}

export interface AnalyticsView {
  /** null: this month's figures are not known (yet), which is not the same as a month without entries. */
  summary: PeriodSummary | null;
  breakdown: CategoryBreakdownRow[];
  trend: TrendPoint[];
  topMerchants: TopMerchant[];
  loading: boolean;
  error: string | null;
}

/**
 * What to show for `request`. Figures only appear under the ledger and month
 * they were loaded for: a slow or failed load leaves a month blank instead of
 * showing another month's figures under its name.
 */
export function analyticsView(
  request: AnalyticsRequest,
  loaded: LoadedAnalytics | null,
  settled: SettledRequest | null,
): AnalyticsView {
  const sameLedger = loaded?.ledger === request.ledger ? loaded : null;
  const sameMonth =
    sameLedger?.range.start === request.range.start && sameLedger.range.end === request.range.end ? sameLedger : null;
  const finished = settled?.id === request.id ? settled : null;
  return {
    summary: sameMonth?.summary ?? null,
    breakdown: sameMonth?.breakdown ?? [],
    topMerchants: sameMonth?.topMerchants ?? [],
    // Every bar names its own month, so the chart is right whichever month is picked.
    trend: sameLedger?.trend ?? [],
    loading: finished === null,
    error: finished?.error ?? null,
  };
}
