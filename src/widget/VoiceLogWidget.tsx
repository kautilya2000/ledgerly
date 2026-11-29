import { FlexWidget, SvgWidget, TextWidget } from 'react-native-android-widget';

import { WIDGET_LINKS } from './widgetSnapshot';

const MIC_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" x2="12" y1="19" y2="22"/></svg>';

/**
 * Home-screen widget: a single "Hey Jarvis" mic. Tapping it opens Jarvis
 * already listening. It deliberately shows no balances, amounts or names:
 * home screens are visible to anyone holding the phone.
 */
export function VoiceLogWidget() {
  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri: WIDGET_LINKS.jarvis }}
      style={{
        height: 'match_parent',
        width: 'match_parent',
        backgroundColor: '#0B0F19',
        borderRadius: 28,
        justifyContent: 'center',
        alignItems: 'center',
        flexGap: 8,
        padding: 10,
      }}
    >
      <FlexWidget
        style={{
          width: 64,
          height: 64,
          borderRadius: 32,
          backgroundGradient: { from: '#8B5CF6', to: '#22D3EE', orientation: 'TL_BR' },
          justifyContent: 'center',
          alignItems: 'center',
        }}
      >
        <SvgWidget svg={MIC_SVG} style={{ width: 30, height: 30 }} />
      </FlexWidget>
      <TextWidget text="Hey Jarvis" style={{ fontSize: 13, fontWeight: '600', color: '#F1F5F9' }} />
    </FlexWidget>
  );
}
