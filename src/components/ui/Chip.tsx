import * as Haptics from 'expo-haptics';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { radii, spacing, useTheme } from '@/theme';

import { Text } from './Text';

export interface ChipProps {
  label: string;
  selected?: boolean;
  onPress: () => void;
  icon?: ReactNode;
  /** Accent used when selected (defaults to the brand accent). */
  tint?: string;
  accessibilityLabel?: string;
}

export function Chip({ label, selected = false, onPress, icon, tint, accessibilityLabel }: ChipProps) {
  const { colors } = useTheme();
  const accent = tint ?? colors.accent;
  return (
    <Pressable
      onPress={() => {
        Haptics.selectionAsync().catch(() => undefined);
        onPress();
      }}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={accessibilityLabel ?? label}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.xs,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm,
        minHeight: 38,
        borderRadius: radii.pill,
        borderWidth: selected ? 1.5 : 1,
        borderColor: selected ? accent : colors.border,
        backgroundColor: pressed ? colors.surfacePressed : selected ? colors.surfaceMuted : colors.surface,
      })}
    >
      {icon ? <View>{icon}</View> : null}
      <Text variant="subhead" color={selected ? 'textPrimary' : 'textSecondary'}>
        {label}
      </Text>
    </Pressable>
  );
}
