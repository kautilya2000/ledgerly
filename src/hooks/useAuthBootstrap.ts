import { useEffect } from 'react';

import { supabase } from '@/lib/supabase';
import { useCategoryStore } from '@/stores/categoryStore';
import { useDeviceSettingsStore } from '@/stores/deviceSettingsStore';
import { useHouseholdStore } from '@/stores/householdStore';
import { useLedgerStore } from '@/stores/ledgerStore';
import { useSessionStore } from '@/stores/sessionStore';
import { useStatementStore } from '@/stores/statementStore';
import { stopCarConversation } from '@/services/carJarvis';
import { forgetBrandLookups } from '@/services/brandLogos';
import { cancelMonthlyStatementReminder } from '@/services/notifications';
import { forgetLastCarEntry } from '@/services/quickLog';
import { clearLocalStatements } from '@/services/statements';

/**
 * Mount once at the root. Restores the stored session, follows auth events,
 * and loads the profile + households whenever the signed-in user changes.
 */
export function useAuthBootstrap() {
  const userId = useSessionStore((s) => s.user?.id ?? null);

  useEffect(() => {
    let cancelled = false;
    const { setSession, setPasswordRecovery } = useSessionStore.getState();

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!cancelled) setSession(data.session);
      })
      .catch(() => {
        if (!cancelled) setSession(null);
      });

    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      // Must stay synchronous: awaiting Supabase calls inside this callback
      // can deadlock the auth lock. Data loading happens in the effect below.
      if (event === 'PASSWORD_RECOVERY') setPasswordRecovery(true);
      if (event === 'SIGNED_OUT') {
        useHouseholdStore.getState().reset();
        useLedgerStore.getState().reset();
        useCategoryStore.getState().reset();
        useStatementStore.getState().reset();
        // The next person to sign in on this device shouldn't get this account's reminders.
        void cancelMonthlyStatementReminder();
        void stopCarConversation().catch(() => undefined);
        void forgetLastCarEntry().catch(() => undefined);
        void forgetBrandLookups().catch(() => undefined);
        try {
          clearLocalStatements();
        } catch {
          // Nothing saved, or storage unavailable.
        }
        useDeviceSettingsStore.getState().resetForSignOut();
      }
      setSession(session);
    });

    return () => {
      cancelled = true;
      data.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    (async () => {
      const profile = await useSessionStore.getState().loadProfile();
      if (!cancelled && profile) await useHouseholdStore.getState().refresh();
    })().catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [userId]);
}
