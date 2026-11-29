import { useMemo } from 'react';

import { DEFAULT_CURRENCY } from '@/constants/currencies';
import type { StatementContext } from '@/services/statements';
import { useActiveHousehold } from '@/stores/householdStore';
import { displayNameOf, useSessionStore } from '@/stores/sessionStore';

import { useLedgerScope } from './useLedgerScope';

/** Everything statement generation needs for the scope currently on screen. */
export function useStatementContext(): StatementContext | null {
  const { scope, currency } = useLedgerScope();
  const user = useSessionStore((s) => s.user);
  const profile = useSessionStore((s) => s.profile);
  const household = useActiveHousehold();

  return useMemo(() => {
    if (!scope || !user) return null;
    return {
      scope,
      userId: user.id,
      holderName: displayNameOf(profile, user),
      household: household ? { id: household.id, name: household.name, currency: household.currency } : null,
      currency,
    };
  }, [scope, user, profile, household, currency]);
}

/** Personal + (if any) household contexts, for the monthly automation. */
export function useAllStatementContexts(): StatementContext[] {
  const user = useSessionStore((s) => s.user);
  const profile = useSessionStore((s) => s.profile);
  const household = useActiveHousehold();

  return useMemo(() => {
    if (!user || !profile) return [];
    const holderName = displayNameOf(profile, user);
    const h = household ? { id: household.id, name: household.name, currency: household.currency } : null;
    const list: StatementContext[] = [
      { scope: { kind: 'personal', userId: user.id }, userId: user.id, holderName, household: h, currency: profile.currency ?? DEFAULT_CURRENCY },
    ];
    if (h) list.push({ scope: { kind: 'household', householdId: h.id }, userId: user.id, holderName, household: h, currency: h.currency });
    return list;
  }, [user, profile, household]);
}
