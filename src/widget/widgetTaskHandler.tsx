import type { WidgetTaskHandlerProps } from 'react-native-android-widget';

import { VoiceLogWidget } from './VoiceLogWidget';
import { loadWidgetSnapshot, WIDGET_NAME } from './widgetSnapshot';

/**
 * Runs headlessly when Android adds, resizes or refreshes the widget.
 * Button taps use OPEN_URI deep links, so they never reach this handler.
 */
export async function widgetTaskHandler(props: WidgetTaskHandlerProps): Promise<void> {
  if (props.widgetInfo.widgetName !== WIDGET_NAME) return;
  switch (props.widgetAction) {
    case 'WIDGET_ADDED':
    case 'WIDGET_UPDATE':
    case 'WIDGET_RESIZED':
      props.renderWidget(<VoiceLogWidget snapshot={await loadWidgetSnapshot()} />);
      break;
    default:
      break;
  }
}
