import type { WidgetTaskHandlerProps } from 'react-native-android-widget';

import { VoiceLogWidget } from './VoiceLogWidget';
import { WIDGET_NAME } from './widgetSnapshot';

/**
 * Runs headlessly when Android adds, resizes or refreshes the widget.
 * The mic tap uses an OPEN_URI deep link, so it never reaches this handler.
 */
export async function widgetTaskHandler(props: WidgetTaskHandlerProps): Promise<void> {
  if (props.widgetInfo.widgetName !== WIDGET_NAME) return;
  switch (props.widgetAction) {
    case 'WIDGET_ADDED':
    case 'WIDGET_UPDATE':
    case 'WIDGET_RESIZED':
      props.renderWidget(<VoiceLogWidget />);
      break;
    default:
      break;
  }
}
