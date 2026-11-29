import { useEffect } from 'react';
import { Platform } from 'react-native';
import { requestWidgetUpdate } from 'react-native-android-widget';

import { useLedgerScope } from '@/hooks/useLedgerScope';
import { useActiveHousehold } from '@/stores/householdStore';
import { useLedgerStore } from '@/stores/ledgerStore';
import { formatMoney } from '@/utils/currency';
import { formatMonthYear } from '@/utils/date';

import { VoiceLogWidget } from './VoiceLogWidget';
import { saveWidgetSnapshot, WIDGET_NAME, type WidgetSnapshot } from './widgetSnapshot';

/** Keep the Android home-screen widget showing this month's totals. Mount once in the tabs layout. */
export function useWidgetSync() {
  const summary = useLedgerStore((s) => s.summary);
  const { currency, isFamily } = useLedgerScope();
  const household = useActiveHousehold();

  useEffect(() => {
    if (Platform.OS !== 'android' || !summary) return;
    const snapshot: WidgetSnapshot = {
      monthLabel: formatMonthYear(new Date()).split(' ')[0] ?? '',
      spent: formatMoney(summary.totalDebit, { currency }),
      income: formatMoney(summary.totalCredit, { currency }),
      scopeLabel: isFamily && household ? household.name : 'Personal',
      signedIn: true,
      updatedAt: Date.now(),
    };
    void saveWidgetSnapshot(snapshot).then(() =>
      requestWidgetUpdate({
        widgetName: WIDGET_NAME,
        renderWidget: () => <VoiceLogWidget snapshot={snapshot} />,
        // No widget on the home screen yet — nothing to do.
        widgetNotFound: () => undefined,
      }).catch(() => undefined),
    );
  }, [summary, currency, isFamily, household]);
}

/** On sign-out, blank the widget so the next person doesn't see the previous totals. */
export async function clearWidget(): Promise<void> {
  if (Platform.OS !== 'android') return;
  const { EMPTY_SNAPSHOT } = await import('./widgetSnapshot');
  await saveWidgetSnapshot(EMPTY_SNAPSHOT);
  await requestWidgetUpdate({
    widgetName: WIDGET_NAME,
    renderWidget: () => <VoiceLogWidget snapshot={EMPTY_SNAPSHOT} />,
    widgetNotFound: () => undefined,
  }).catch(() => undefined);
}
