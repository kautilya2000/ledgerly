import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { listReports } from '@/services/reports';
import { deleteStatement, generateStatement, healStatements, type StatementContext } from '@/services/statements';
import type { LedgerScope } from '@/services/transactions';
import type { DateRange, MonthlyReport } from '@/types/domain';

import { scopeKey } from './ledgerStore';
import { useSessionStore } from './sessionStore';

interface StatementState {
  scopeKey: string;
  reports: MonthlyReport[];
  loading: boolean;
  error: string | null;
  /** Freshly auto-generated statements to announce on Home (newest first). */
  announced: MonthlyReport[];
  /** Banner ids the user dismissed (persisted). */
  dismissed: string[];

  load: (scope: LedgerScope) => Promise<void>;
  generate: (ctx: StatementContext, range: DateRange, isMonthly: boolean) => Promise<MonthlyReport>;
  announce: (report: MonthlyReport) => void;
  dismiss: (reportId: string) => void;
  remove: (report: MonthlyReport) => Promise<void>;
  reset: () => void;
}

export const useStatementStore = create<StatementState>()(
  persist(
    (set, get) => ({
      scopeKey: 'none',
      reports: [],
      loading: false,
      error: null,
      announced: [],
      dismissed: [],

      load: async (scope) => {
        const key = scopeKey(scope);
        set((s) => ({ loading: true, error: null, ...(s.scopeKey !== key ? { reports: [], scopeKey: key } : null) }));
        try {
          const reports = await listReports(scope);
          if (get().scopeKey === key) set({ reports });
          // Correct statements whose entries changed since they were made (cleared, edited, deleted…).
          const userId = useSessionStore.getState().user?.id;
          if (userId && reports.length > 0) {
            const healed = await healStatements(reports, userId);
            if (healed.changed > 0 && get().scopeKey === key) {
              const byId = new Map(healed.reports.map((r) => [r.id, r]));
              set((s) => ({
                reports: s.reports.map((r) => byId.get(r.id) ?? r),
                announced: s.announced.map((r) => byId.get(r.id) ?? r),
              }));
            }
          }
        } catch (error) {
          if (get().scopeKey === key)
            set({ error: error instanceof Error ? error.message : 'Could not load statements' });
        } finally {
          if (get().scopeKey === key) set({ loading: false });
        }
      },

      generate: async (ctx, range, isMonthly) => {
        const { report } = await generateStatement(ctx, range, { isMonthly });
        if (get().scopeKey === scopeKey(ctx.scope)) {
          set((s) => ({
            reports: [report, ...s.reports.filter((r) => r.id !== report.id)].sort(
              (a, b) => b.period_start.localeCompare(a.period_start) || b.generated_at.localeCompare(a.generated_at),
            ),
          }));
        }
        return report;
      },

      announce: (report) =>
        set((s) => ({ announced: [report, ...s.announced.filter((r) => r.id !== report.id)].slice(0, 4) })),

      dismiss: (reportId) =>
        set((s) => ({
          dismissed: [reportId, ...s.dismissed.filter((id) => id !== reportId)].slice(0, 50),
          announced: s.announced.filter((r) => r.id !== reportId),
        })),

      remove: async (report) => {
        await deleteStatement(report);
        set((s) => ({
          reports: s.reports.filter((r) => r.id !== report.id),
          announced: s.announced.filter((r) => r.id !== report.id),
        }));
      },

      reset: () => set({ scopeKey: 'none', reports: [], announced: [], error: null, loading: false }),
    }),
    {
      name: 'ledgerly.statements',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ dismissed }) => ({ dismissed }),
    },
  ),
);
