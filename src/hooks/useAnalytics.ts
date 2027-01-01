import { useEffect, useState } from 'react';

import { analyticsView, type AnalyticsView, type LoadedAnalytics, type SettledRequest } from '@/domain/analyticsView';
import { fetchCategoryBreakdown, fetchMonthlyTrend, fetchPeriodSummary, fetchTopMerchants } from '@/services/analytics';
import { toAppError } from '@/services/errors';
import { useLedgerStore } from '@/stores/ledgerStore';
import type { DateRange } from '@/types/domain';

import { useLedgerScope } from './useLedgerScope';

/** Everything the Analytics tab shows for one month, refetched when the ledger changes. */
export function useAnalytics(range: DateRange, trendMonths = 6): AnalyticsView & { reload: () => void } {
  const { key, householdId, scope } = useLedgerScope();
  const version = useLedgerStore((s) => s.version);
  const [loaded, setLoaded] = useState<LoadedAnalytics | null>(null);
  const [settled, setSettled] = useState<SettledRequest | null>(null);
  const [nonce, setNonce] = useState(0);
  // Changes whenever something has to be fetched again.
  const id = [key, range.start, range.end, trendMonths, version, nonce].join('|');

  useEffect(() => {
    if (!scope) return;
    let cancelled = false;
    // Coming back to a month that failed earlier: loading again, not still failed.
    setSettled(null);
    Promise.all([
      fetchPeriodSummary(range, householdId),
      fetchCategoryBreakdown(range, householdId, 'debit'),
      fetchMonthlyTrend(trendMonths, householdId),
      fetchTopMerchants(range, householdId, 5),
    ])
      .then(([summary, breakdown, trend, topMerchants]) => {
        if (cancelled) return;
        setLoaded({ ledger: key, range, summary, breakdown, trend, topMerchants });
        setSettled({ id, error: null });
      })
      .catch((e: unknown) => {
        if (!cancelled) setSettled({ id, error: toAppError(e).message });
      });
    return () => {
      cancelled = true;
    };
    // `id` covers everything read here; `scope`/`householdId` are identified by `key`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  return { ...analyticsView({ ledger: key, range, id }, loaded, settled), reload: () => setNonce((n) => n + 1) };
}
