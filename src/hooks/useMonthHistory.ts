import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { monthsWithEntries, type MonthHistoryRow } from '@/domain/monthHistory';
import { fetchMonthlyTrend } from '@/services/analytics';
import { toAppError } from '@/services/errors';
import { useLedgerStore } from '@/stores/ledgerStore';

import { useLedgerScope } from './useLedgerScope';

/** The server goes back this far at most: ten years. */
const MONTHS = 120;

/** Totals for every month with entries, re-read when the tab is shown or the ledger changes. */
export function useMonthHistory(): { months: MonthHistoryRow[] | null; error: string | null; refresh: () => void } {
  const { key, scope, householdId } = useLedgerScope();
  const version = useLedgerStore((s) => s.version);
  // Kept with the ledger it belongs to, so Personal never shows Family's months.
  const [loaded, setLoaded] = useState<{ key: string; months: MonthHistoryRow[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pulls, setPulls] = useState(0);
  const refresh = useCallback(() => setPulls((n) => n + 1), []);

  useFocusEffect(
    useCallback(() => {
      if (!scope) return;
      let cancelled = false;
      fetchMonthlyTrend(MONTHS, householdId)
        .then((trend) => {
          if (cancelled) return;
          setLoaded({ key, months: monthsWithEntries(trend) });
          setError(null);
        })
        .catch((e: unknown) => {
          if (!cancelled) setError(toAppError(e).message);
        });
      return () => {
        cancelled = true;
      };
      // `scope`/`householdId` are identified by `key`; `version` and `pulls` are only triggers.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key, version, pulls]),
  );

  return { months: loaded?.key === key ? loaded.months : null, error, refresh };
}
