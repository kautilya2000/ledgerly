import { useEffect } from 'react';
import { Platform } from 'react-native';
import { requestWidgetUpdate } from 'react-native-android-widget';

import { VoiceLogWidget } from './VoiceLogWidget';
import { purgeLegacyWidgetData, WIDGET_NAME } from './widgetSnapshot';

/**
 * Once per app launch, redraw any placed widget with the current mic-only
 * design (replacing older versions that showed totals) and delete the totals
 * older versions saved on the device. Mount once in the tabs layout.
 */
export function useWidgetSync() {
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    void purgeLegacyWidgetData();
    requestWidgetUpdate({
      widgetName: WIDGET_NAME,
      renderWidget: () => <VoiceLogWidget />,
      widgetNotFound: () => undefined,
    }).catch(() => undefined);
  }, []);
}
