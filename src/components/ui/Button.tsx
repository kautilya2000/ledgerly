import * as Haptics from 'expo-haptics';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { layout, motion, radii, spacing, useTheme } from '@/theme';

import { Text } from './Text';

type Variant = 'primary' | 'secondary' | 'ghost' | 'credit' | 'debit' | 'danger';

export interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: Variant;
  size?: 'md' | 'lg';
  icon?: ReactNode;
  loading?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
  haptic?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityHint?: string;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'lg',
  icon,
  loading = false,
  disabled = false,
  fullWidth = false,
  haptic = true,
  style,
  accessibilityHint,
}: ButtonProps) {
  const { colors } = useTheme();
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  const fill: Record<Variant, { bg: string; fg: 'textOnAccent' | 'textPrimary' | 'accent'; border?: string }> = {
    primary: { bg: colors.accent, fg: 'textOnAccent' },
    secondary: { bg: colors.surfaceMuted, fg: 'textPrimary', border: colors.border },
    ghost: { bg: 'transparent', fg: 'accent' },
    credit: { bg: colors.credit, fg: 'textOnAccent' },
    debit: { bg: colors.debit, fg: 'textOnAccent' },
    danger: { bg: colors.danger, fg: 'textOnAccent' },
  };
  const { bg, fg, border } = fill[variant];
  const inactive = disabled || loading;

  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      hitSlop={layout.hitSlop}
      onPressIn={() => {
        scale.value = withSpring(motion.pressScale, motion.spring.snappy);
      }}
      onPressOut={() => {
        scale.value = withSpring(1, motion.spring.snappy);
      }}
      onPress={() => {
        if (haptic) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
        onPress();
      }}
      style={[
        {
          minHeight: size === 'lg' ? 52 : layout.minTouchTarget,
          paddingHorizontal: size === 'lg' ? spacing.xxl : spacing.lg,
          borderRadius: radii.md,
          backgroundColor: bg,
          borderWidth: border ? 1 : 0,
          borderColor: border,
          alignItems: 'center',
          justifyContent: 'center',
          alignSelf: fullWidth ? 'stretch' : 'auto',
          opacity: inactive ? 0.55 : 1,
        },
        animated,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={colors[fg]} />
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          {icon}
          <Text variant="bodyStrong" color={fg}>
            {label}
          </Text>
        </View>
      )}
    </AnimatedPressable>
  );
}
