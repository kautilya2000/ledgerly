import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { MONTHLY_REPORT_SCHEDULE } from '@/constants/config';
import { env } from '@/lib/env';

export const MONTHLY_STATEMENT_ID = 'monthly-statement';
export const STATEMENT_CHANNEL_ID = 'statements';
export const STATEMENT_NOTIFICATION_KIND = 'monthly-statement';

// Show the banner even when the app is open.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

async function ensureChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(STATEMENT_CHANNEL_ID, {
    name: 'Monthly statements',
    description: 'A reminder on the 1st when last month’s statement is ready.',
    importance: Notifications.AndroidImportance.DEFAULT,
  });
}

export type NotificationPermission = 'granted' | 'denied' | 'undetermined';

export async function getNotificationPermission(): Promise<NotificationPermission> {
  const { status } = await Notifications.getPermissionsAsync();
  return status === 'granted' ? 'granted' : status === 'denied' ? 'denied' : 'undetermined';
}

export async function requestNotificationPermission(): Promise<boolean> {
  await ensureChannel();
  const current = await Notifications.getPermissionsAsync();
  if (current.status === 'granted') return true;
  if (!current.canAskAgain) return false;
  const next = await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: false, allowBadge: false } });
  return next.status === 'granted';
}

/**
 * Repeating local notification on the 1st of every month at 09:00 (device time).
 * Local notifications can't run code, so the statement itself is generated
 * when the app next opens (see useMonthlyStatements) — usually by tapping this.
 */
export async function scheduleMonthlyStatementReminder(): Promise<boolean> {
  if ((await getNotificationPermission()) !== 'granted') return false;
  await ensureChannel();
  await Notifications.cancelScheduledNotificationAsync(MONTHLY_STATEMENT_ID).catch(() => undefined);

  const { day, hour, minute } = MONTHLY_REPORT_SCHEDULE;
  const trigger: Notifications.NotificationTriggerInput =
    Platform.OS === 'ios'
      ? { type: Notifications.SchedulableTriggerInputTypes.CALENDAR, day, hour, minute, repeats: true }
      : { type: Notifications.SchedulableTriggerInputTypes.MONTHLY, day, hour, minute, channelId: STATEMENT_CHANNEL_ID };

  await Notifications.scheduleNotificationAsync({
    identifier: MONTHLY_STATEMENT_ID,
    content: {
      title: 'Your monthly statement is ready',
      body: `Tap to open last month’s ${env.appName} report and share it with your family.`,
      data: { kind: STATEMENT_NOTIFICATION_KIND },
    },
    trigger,
  });
  return true;
}

export async function cancelMonthlyStatementReminder(): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(MONTHLY_STATEMENT_ID).catch(() => undefined);
}

export async function isMonthlyReminderScheduled(): Promise<boolean> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  return scheduled.some((n) => n.identifier === MONTHLY_STATEMENT_ID);
}
