import AsyncStorage from '@react-native-async-storage/async-storage';

/** The widget opens the Jarvis card over the home screen (QuickCaptureActivity, plugins/withQuickCapture.js). */
export const WIDGET_LINKS = {
  jarvis: 'ledgerly-capture://jarvis',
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
