import * as Haptics from 'expo-haptics';
import { useCallback, useState } from 'react';
import { Alert } from 'react-native';

import { toAppError } from '@/services/errors';
import {
  ensureStatementFile,
  previewStatement,
  reportLabel,
  saveStatementToDevice,
  shareStatement,
} from '@/services/statements';
import { useStatementStore } from '@/stores/statementStore';
import { toast } from '@/stores/toastStore';
import type { MonthlyReport } from '@/types/domain';

import { useStatementContext } from './useStatementContext';

export type StatementAction = 'preview' | 'share' | 'save' | 'delete';

/** Preview / share / save / delete for archived statements, with per-report busy state. */
export function useStatementActions() {
  const ctx = useStatementContext();
  const [busy, setBusy] = useState<{ id: string; action: StatementAction } | null>(null);

  const run = useCallback(
    async (report: MonthlyReport, action: StatementAction, fn: () => Promise<void>) => {
      if (busy) return;
      setBusy({ id: report.id, action });
      try {
        await fn();
      } catch (error) {
        toast.error(toAppError(error).message);
      } finally {
        setBusy(null);
      }
    },
    [busy],
  );

  const fileFor = useCallback(
    async (report: MonthlyReport) => {
      if (!ctx) throw new Error('Not signed in');
      return ensureStatementFile(ctx, report);
    },
    [ctx],
  );

  const preview = (report: MonthlyReport) =>
    run(report, 'preview', async () => {
      await previewStatement(await fileFor(report), reportLabel(report));
    });

  const share = (report: MonthlyReport) =>
    run(report, 'share', async () => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
      await shareStatement(await fileFor(report), reportLabel(report));
    });

  const save = (report: MonthlyReport) =>
    run(report, 'save', async () => {
      const where = await saveStatementToDevice(await fileFor(report), reportLabel(report));
      if (where) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
        toast.success(where);
      }
    });

  const remove = (report: MonthlyReport) =>
    new Promise<void>((resolve) => {
      Alert.alert('Delete this statement?', 'It’s removed from your archive and this device. Your transactions are not affected.', [
        { text: 'Cancel', style: 'cancel', onPress: () => resolve() },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            void run(report, 'delete', () => useStatementStore.getState().remove(report)).finally(resolve);
          },
        },
      ]);
    });

  return { preview, share, save, remove, busy, ready: Boolean(ctx) };
}
