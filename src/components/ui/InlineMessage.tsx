import { AlertCircle, CheckCircle2, Info } from 'lucide-react-native';
import { View } from 'react-native';

import { radii, spacing, useTheme } from '@/theme';

import { Text } from './Text';

export interface InlineMessageProps {
  tone: 'error' | 'success' | 'info';
  message: string;
  title?: string;
}

export function InlineMessage({ tone, message, title }: InlineMessageProps) {
  const { colors } = useTheme();
  const config = {
    error: { fg: colors.danger, bg: colors.debitSurface, Icon: AlertCircle, color: 'danger' as const },
    success: { fg: colors.success, bg: colors.creditSurface, Icon: CheckCircle2, color: 'success' as const },
    info: { fg: colors.accent, bg: colors.accentMuted, Icon: Info, color: 'accent' as const },
  }[tone];

  return (
    <View
      accessibilityRole={tone === 'error' ? 'alert' : 'text'}
      accessibilityLiveRegion="polite"
      style={{
        flexDirection: 'row',
        gap: spacing.sm,
        padding: spacing.md,
        borderRadius: radii.md,
        backgroundColor: config.bg,
        alignItems: 'flex-start',
      }}
    >
      <config.Icon size={18} color={config.fg} style={{ marginTop: 1 }} />
      <View style={{ flex: 1, gap: 2 }}>
        {title ? (
          <Text variant="subhead" color={config.color}>
            {title}
          </Text>
        ) : null}
        <Text variant="caption" color="textPrimary">
          {message}
        </Text>
      </View>
    </View>
  );
}
