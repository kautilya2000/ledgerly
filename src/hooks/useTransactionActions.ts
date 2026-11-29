import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useCallback } from 'react';

import { toAppError } from '@/services/errors';
import { useLedgerStore } from '@/stores/ledgerStore';
import { useSessionStore } from '@/stores/sessionStore';
import { toast } from '@/stores/toastStore';
import type { Transaction } from '@/types/domain';

/** Open / edit / delete-with-undo handlers shared by every transaction list. */
export function useTransactionActions(onChanged?: () => void) {
  const userId = useSessionStore((s) => s.user?.id);

  const open = useCallback((tx: Transaction) => {
    router.push({ pathname: '/transaction/editor', params: { id: tx.id } });
  }, []);

  const remove = useCallback(
    (tx: Transaction) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined);
      useLedgerStore
        .getState()
        .remove(tx.id)
        .then(() => {
          onChanged?.();
          toast.show({
            message: `Deleted ${(tx.type === 'debit' ? tx.merchant : tx.source) ?? tx.category.name}`,
            action: {
              label: 'Undo',
              onPress: () => {
                useLedgerStore
                  .getState()
                  .restore(tx)
                  .then(() => onChanged?.())
                  .catch((e: unknown) => toast.error(toAppError(e).message));
              },
            },
          });
        })
        .catch((e: unknown) => toast.error(toAppError(e).message));
    },
    [onChanged],
  );

  /** Swipe actions only for the user's own rows (RLS would reject the rest). */
  const canModify = useCallback((tx: Transaction) => tx.user_id === userId, [userId]);

  return { open, edit: open, remove, canModify };
}
