import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect, useRef } from 'react';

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
import { previousMonthRange } from '@/utils/date';

import { useAllStatementContexts } from './useStatementContext';

/** Let the dashboard finish loading before rendering PDFs. */
const START_DELAY_MS = 2500;

/** Checked once per scope+month per app session. */
const checked = new Set<string>();

/**
 * 1st-of-the-month automation (mount once, in the tabs layout):
 *  - keeps the repeating 09:00 reminder scheduled while statements are enabled;
 *  - on launch (on the 1st or any later day), creates last month's personal
 *    and family statements if they don't exist yet and there was activity,
 *    then announces them with a banner on Home;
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
  useEffect(() => {
    if (!enabled || contexts.length === 0) return;
    const range = previousMonthRange();
    const timer = setTimeout(() => {
      if (running.current) return;
      running.current = true;
      (async () => {
        for (const ctx of contexts) {
          const key = `${scopeKey(ctx.scope)}:${range.start}`;
          if (checked.has(key)) continue;
          checked.add(key);
          try {
            if (await findMonthlyReport(ctx, range.start)) continue;
            const householdId = ctx.scope.kind === 'household' ? ctx.scope.householdId : null;
            const summary = await fetchPeriodSummary(range, householdId);
            // Nothing happened and nothing carried over: no statement to send.
            if (summary.transactionCount === 0 && summary.openingBalance === 0) continue;
            const report = await useStatementStore.getState().generate(ctx, range, true);
            useStatementStore.getState().announce(report);
          } catch (error) {
            // Try again next launch.
            checked.delete(key);
            console.warn('Monthly statement generation failed', error);
          }
        }
      })().finally(() => {
        running.current = false;
      });
    }, START_DELAY_MS);
    return () => clearTimeout(timer);
    // `contexts` is identified by `contextKey`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, contextKey]);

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
