import { ChevronRight } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, Switch, View } from 'react-native';

import { radii, spacing, useTheme } from '@/theme';

import { Text } from './Text';

export interface ListRowProps {
  title: string;
  subtitle?: string;
  /** Icon element shown in a tinted square on the left. */
  icon?: ReactNode;
  iconBackground?: string;
  /** Right-aligned value text ("USD", "Dark"). */
  value?: string;
  onPress?: () => void;
  /** Renders a Switch instead of a chevron. */
  switchValue?: boolean;
  onSwitchChange?: (value: boolean) => void;
  destructive?: boolean;
  disabled?: boolean;
  trailing?: ReactNode;
  /** Set false when pressing the row doesn't open another screen. */
  showChevron?: boolean;
  isLast?: boolean;
}

/** Settings-style row. Group several inside a <Card padding="none">. */
export function ListRow({
  title,
  subtitle,
  icon,
  iconBackground,
  value,
  onPress,
  switchValue,
  onSwitchChange,
  destructive = false,
  disabled = false,
  trailing,
  showChevron = true,
  isLast = false,
}: ListRowProps) {
  const { colors } = useTheme();
  const hasSwitch = typeof switchValue === 'boolean';

  const content = (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.md,
        minHeight: 56,
        borderBottomWidth: isLast ? 0 : 1,
        borderBottomColor: colors.divider,
        opacity: disabled ? 0.5 : 1,
      }}
    >
      {icon ? (
        <View
          style={{
            width: 34,
            height: 34,
            borderRadius: radii.sm,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: iconBackground ?? colors.accentMuted,
          }}
        >
          {icon}
        </View>
      ) : null}
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="callout" color={destructive ? 'danger' : 'textPrimary'}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="caption" color="textSecondary">
            {subtitle}
          </Text>
        ) : null}
      </View>
      {value ? (
        <Text variant="subhead" color="textSecondary">
          {value}
        </Text>
      ) : null}
      {trailing}
      {hasSwitch ? (
        <Switch
          value={switchValue}
          onValueChange={onSwitchChange}
          disabled={disabled}
          trackColor={{ true: colors.accent, false: colors.surfacePressed }}
          thumbColor="#FFFFFF"
          accessibilityLabel={title}
        />
      ) : onPress && !destructive && showChevron ? (
        <ChevronRight size={18} color={colors.textTertiary} />
      ) : null}
    </View>
  );

  if (!onPress || hasSwitch) return content;

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={value ? `${title}, ${value}` : title}
      style={({ pressed }) => ({ backgroundColor: pressed ? colors.surfacePressed : 'transparent' })}
    >
      {content}
    </Pressable>
  );
}
