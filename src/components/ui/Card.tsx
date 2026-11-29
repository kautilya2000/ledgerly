import { BlurView } from 'expo-blur';
import type { ReactNode } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { borderWidths, elevation, radii, spacing, useTheme } from '@/theme';

export interface CardProps {
  children: ReactNode;
  /** Translucent frosted glass (iOS blur; tinted surface on Android/web). */
  glass?: boolean;
  padding?: keyof typeof spacing;
  elevated?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function Card({ children, glass = false, padding = 'lg', elevated = false, style }: CardProps) {
  const theme = useTheme();
  const base: ViewStyle = {
    borderRadius: radii.lg,
    borderWidth: borderWidths.hairline,
    borderColor: theme.colors.border,
    padding: spacing[padding],
    overflow: 'hidden',
    ...(elevated ? elevation(2, theme.isDark, theme.colors.shadow) : null),
  };

  // Android's BlurView is costly and inconsistent across devices; a tinted
  // translucent surface reads the same in practice.
  if (glass && Platform.OS === 'ios') {
    return (
      <View style={[base, { padding: 0 }, style]}>
        <BlurView intensity={40} tint={theme.blurTint} style={StyleSheet.absoluteFill} />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: theme.colors.surfaceGlass }]} />
        <View style={{ padding: spacing[padding] }}>{children}</View>
      </View>
    );
  }

  return (
    <View style={[base, { backgroundColor: glass ? theme.colors.surfaceGlass : theme.colors.surface }, style]}>
      {children}
    </View>
  );
}
