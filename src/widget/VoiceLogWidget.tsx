import { FlexWidget, SvgWidget, TextWidget } from 'react-native-android-widget';

import { WIDGET_LINKS, type WidgetSnapshot } from './widgetSnapshot';

// Widgets render to Android RemoteViews: only these primitives, fixed colors.
const BG = '#0B0F19';
const CARD = '#131A2A';
const TEXT = '#F1F5F9';
const MUTED = '#94A3B8';
const CREDIT = '#10B981';
const DEBIT = '#F43F5E';

const MIC_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" x2="12" y1="19" y2="22"/></svg>';

function PillButton({ label, color, uri }: { label: string; color: `#${string}`; uri: string }) {
  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri }}
      style={{
        flex: 1,
        height: 36,
        borderRadius: 12,
        backgroundColor: CARD,
        borderWidth: 1,
        borderColor: '#26314A',
        justifyContent: 'center',
        alignItems: 'center',
      }}
    >
      <TextWidget text={label} style={{ fontSize: 13, fontWeight: '600', color }} />
    </FlexWidget>
  );
}

/**
 * Home-screen widget: tap the mic to open Jarvis already listening ("$50 at
 * Sam's Club for fuel"), or the buttons for the manual form. Shows this
 * month's spending and income. Android widgets can't use the microphone
 * themselves, so the mic opens the app's voice sheet in one tap.
 */
export function VoiceLogWidget({ snapshot }: { snapshot: WidgetSnapshot }) {
  return (
    <FlexWidget
      clickAction="OPEN_APP"
      style={{
        height: 'match_parent',
        width: 'match_parent',
        backgroundColor: BG,
        borderRadius: 24,
        padding: 14,
        flexDirection: 'row',
        alignItems: 'center',
        flexGap: 14,
      }}
    >
      <FlexWidget style={{ flex: 1, height: 'match_parent', justifyContent: 'space-between' }}>
        <FlexWidget style={{ flexDirection: 'column' }}>
          <TextWidget
            text={snapshot.signedIn ? `${snapshot.scopeLabel} · ${snapshot.monthLabel}` : 'Ledgerly'}
            style={{ fontSize: 12, color: MUTED }}
            maxLines={1}
          />
          <TextWidget text={snapshot.signedIn ? snapshot.spent : 'Sign in to start'} style={{ fontSize: 22, fontWeight: '700', color: TEXT }} maxLines={1} />
          {snapshot.signedIn ? (
            <TextWidget text={`spent · ${snapshot.income} in`} style={{ fontSize: 12, color: CREDIT }} maxLines={1} />
          ) : null}
        </FlexWidget>
        <FlexWidget style={{ flexDirection: 'row', flexGap: 8, width: 'match_parent' }}>
          <PillButton label="− Expense" color={DEBIT} uri={WIDGET_LINKS.expense} />
          <PillButton label="+ Income" color={CREDIT} uri={WIDGET_LINKS.income} />
        </FlexWidget>
      </FlexWidget>

      <FlexWidget
        clickAction="OPEN_URI"
        clickActionData={{ uri: WIDGET_LINKS.jarvis }}
        style={{ alignItems: 'center', justifyContent: 'center', flexGap: 6 }}
      >
        <FlexWidget
          style={{
            width: 72,
            height: 72,
            borderRadius: 36,
            backgroundGradient: { from: '#8B5CF6', to: '#22D3EE', orientation: 'TL_BR' },
            justifyContent: 'center',
            alignItems: 'center',
          }}
        >
          <SvgWidget svg={MIC_SVG} style={{ width: 32, height: 32 }} />
        </FlexWidget>
        <TextWidget text="Hey Jarvis" style={{ fontSize: 12, fontWeight: '600', color: TEXT }} />
      </FlexWidget>
    </FlexWidget>
  );
}
