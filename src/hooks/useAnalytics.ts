import { useEffect, useState } from 'react';

import {
  fetchCategoryBreakdown,
  fetchMonthlyTrend,
  fetchPeriodSummary,
  fetchTopMerchants,
  type TopMerchant,
  type TrendPoint,
} from '@/services/analytics';
import { toAppError } from '@/services/errors';
import { useLedgerStore } from '@/stores/ledgerStore';
import type { CategoryBreakdownRow, DateRange, PeriodSummary } from '@/types/domain';

import { useLedgerScope } from './useLedgerScope';

export interface AnalyticsData {
  summary: PeriodSummary | null;
  breakdown: CategoryBreakdownRow[];
  trend: TrendPoint[];
  topMerchants: TopMerchant[];
  loading: boolean;
  error: string | null;
}

const EMPTY: AnalyticsData = { summary: null, breakdown: [], trend: [], topMerchants: [], loading: true, error: null };

/** Everything the Analytics tab shows for one month, refetched when the ledger changes. */
export function useAnalytics(range: DateRange, trendMonths = 6): AnalyticsData & { reload: () => void } {
  const { key, householdId, scope } = useLedgerScope();
  const version = useLedgerStore((s) => s.version);
  const [data, setData] = useState<AnalyticsData>(EMPTY);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    if (!scope) return;
    let cancelled = false;
    setData((d) => ({ ...d, loading: true, error: null }));
    Promise.all([
      fetchPeriodSummary(range, householdId),
      fetchCategoryBreakdown(range, householdId, 'debit'),
      fetchMonthlyTrend(trendMonths, householdId),
      fetchTopMerchants(range, householdId, 5),
    ])
      .then(([summary, breakdown, trend, topMerchants]) => {
        if (!cancelled) setData({ summary, breakdown, trend, topMerchants, loading: false, error: null });
      })
      .catch((e: unknown) => {
        if (!cancelled) setData((d) => ({ ...d, loading: false, error: toAppError(e).message }));
      });
    return () => {
      cancelled = true;
    };
    // `scope`/`householdId` are identified by `key`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, range.start, range.end, trendMonths, version, nonce]);

  return { ...data, reload: () => setNonce((n) => n + 1) };
}
