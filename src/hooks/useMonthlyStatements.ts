import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';

import { createMissingStatements } from '@/domain/statementCatchUp';
import { fetchPeriodSummary } from '@/services/analytics';
import {
  isMonthlyReminderScheduled,
  scheduleMonthlyStatementReminder,
  STATEMENT_NOTIFICATION_KIND,
} from '@/services/notifications';
import { findMonthlyReport } from '@/services/statements';
import { scopeKey } from '@/stores/ledgerStore';
import { useSessionStore } from '@/stores/sessionStore';
import { useStatementStore } from '@/stores/statementStore';

import { useOnForeground } from './useOnForeground';
import { useAllStatementContexts } from './useStatementContext';

/** Let the dashboard finish loading before rendering PDFs. */
const START_DELAY_MS = 2500;

/** What's settled per scope+month in this app session (see createMissingStatements). */
const checked = new Set<string>();

/**
 * 1st-of-the-month automation (mount once, in the tabs layout):
 *  - keeps the repeating 09:00 reminder scheduled while statements are enabled;
 *  - whenever the app opens or comes back to the front (on the 1st or any later
 *    day), creates last month's personal and family statements if they don't
 *    exist yet and there was activity, then announces them with a banner on Home;
 *  - opens Reports when the reminder notification is tapped.
 */
export function useMonthlyStatements() {
  const enabled = useSessionStore((s) => s.profile?.monthly_report_enabled ?? false);
  const contexts = useAllStatementContexts();
  const contextKey = contexts.map((c) => scopeKey(c.scope)).join('|');
  const running = useRef(false);

  // Reminder schedule (only if notification permission is already granted —
  // the Reports tab asks for permission in context).
  useEffect(() => {
    if (!enabled) return;
    isMonthlyReminderScheduled()
      .then((scheduled) => (scheduled ? undefined : scheduleMonthlyStatementReminder()))
      .catch(() => undefined);
  }, [enabled]);

  // Catch-up generation for the previous month.
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef({ enabled, contexts });
  latest.current = { enabled, contexts };
  const catchUpSoon = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const now = latest.current;
      if (running.current || !now.enabled || now.contexts.length === 0) return;
      running.current = true;
      void createMissingStatements(now.contexts, checked, {
        keyOf: (ctx) => scopeKey(ctx.scope),
        exists: async (ctx, periodStart) => (await findMonthlyReport(ctx, periodStart)) !== null,
        summarize: (ctx, range) =>
          fetchPeriodSummary(range, ctx.scope.kind === 'household' ? ctx.scope.householdId : null),
        create: async (ctx, range) => {
          const report = await useStatementStore.getState().generate(ctx, range, true);
          useStatementStore.getState().announce(report);
        },
        onError: (error) => console.warn('Monthly statement generation failed', error),
      }).finally(() => {
        running.current = false;
      });
    }, START_DELAY_MS);
  }, []);
  useEffect(() => {
    catchUpSoon();
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [enabled, contextKey, catchUpSoon]);
  useOnForeground(catchUpSoon);

  // Tapping the reminder opens the Reports tab.
  const response = Notifications.useLastNotificationResponse();
  const handledResponse = useRef<string | null>(null);
  useEffect(() => {
    const id = response?.notification.request.identifier;
    const kind = (response?.notification.request.content.data as { kind?: string } | undefined)?.kind;
    if (!response || !id || kind !== STATEMENT_NOTIFICATION_KIND) return;
    const key = `${id}:${response.notification.date}`;
    if (handledResponse.current === key) return;
    handledResponse.current = key;
    router.navigate('/reports');
  }, [response]);
}
