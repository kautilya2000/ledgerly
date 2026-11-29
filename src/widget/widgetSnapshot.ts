import AsyncStorage from '@react-native-async-storage/async-storage';

/** Deep link the widget opens (handled by app/(app)/shortcut.tsx). */
export const WIDGET_LINKS = {
  jarvis: 'ledgerly://shortcut?feature=jarvis',
} as const;

export const WIDGET_NAME = 'VoiceLog';

/**
 * Earlier versions saved this month's totals for the widget. The widget no
 * longer shows any financial data, so remove that copy from the device.
 */
const LEGACY_SNAPSHOT_KEY = 'ledgerly.widget-snapshot';

export async function purgeLegacyWidgetData(): Promise<void> {
  await AsyncStorage.removeItem(LEGACY_SNAPSHOT_KEY).catch(() => undefined);
}
