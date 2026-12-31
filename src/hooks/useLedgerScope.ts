import { useEffect, useMemo } from 'react';

import { DEFAULT_CURRENCY } from '@/constants/currencies';
import { supabase } from '@/lib/supabase';
import type { LedgerScope } from '@/services/transactions';
import { useActiveHousehold, useEffectiveViewMode } from '@/stores/householdStore';
import { scopeKey, useLedgerStore } from '@/stores/ledgerStore';
import { useSessionStore } from '@/stores/sessionStore';

import { useOnForeground } from './useOnForeground';

export interface ResolvedScope {
  scope: LedgerScope | null;
  key: string;
  /** null in the Personal view. */
  householdId: string | null;
  /** Currency used to display totals for this scope. */
  currency: string;
  isFamily: boolean;
}

/** The ledger the dashboard is showing: the user's own, or the active household's. */
export function useLedgerScope(): ResolvedScope {
  const userId = useSessionStore((s) => s.user?.id ?? null);
  const profileCurrency = useSessionStore((s) => s.profile?.currency ?? DEFAULT_CURRENCY);
  const household = useActiveHousehold();
  const mode = useEffectiveViewMode();

  return useMemo(() => {
    if (!userId) return { scope: null, key: 'none', householdId: null, currency: profileCurrency, isFamily: false };
    if (mode === 'family' && household) {
      const scope: LedgerScope = { kind: 'household', householdId: household.id };
      return { scope, key: scopeKey(scope), householdId: household.id, currency: household.currency, isFamily: true };
    }
    const scope: LedgerScope = { kind: 'personal', userId };
    return { scope, key: scopeKey(scope), householdId: null, currency: profileCurrency, isFamily: false };
  }, [userId, profileCurrency, household, mode]);
}

/**
 * Load the ledger for the current scope and keep it live: Supabase Realtime
 * pushes inserts/updates from other devices and family members. Totals move on
 * to the new month when the app is reopened after the 1st.
 * Mount once (in the tabs layout).
 */
export function useLedgerSync() {
  const { scope, key } = useLedgerScope();
  useOnForeground(() => useLedgerStore.getState().refreshIfNewMonth());

  useEffect(() => {
    if (!scope) return;
    void useLedgerStore.getState().load(scope);

    const filter = scope.kind === 'personal' ? `user_id=eq.${scope.userId}` : `household_id=eq.${scope.householdId}`;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const channel = supabase
      .channel(`ledger:${key}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'transactions', filter }, () => {
        // Coalesce bursts (e.g. several family members logging at once).
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => useLedgerStore.getState().invalidate(), 400);
      })
      .subscribe();

    return () => {
      if (timer) clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
    // `scope` is derived from `key`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}
