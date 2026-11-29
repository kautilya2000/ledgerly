import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { Pressable, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { motion, radii, spacing, useTheme } from '@/theme';

import { Text } from './Text';

export interface Segment<T extends string> {
  value: T;
  label: string;
  disabled?: boolean;
}

export interface SegmentedControlProps<T extends string> {
  segments: readonly Segment<T>[];
  value: T;
  onChange: (value: T) => void;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

const PAD = 3;

/** Pill toggle with a spring-animated thumb (Personal / Family, theme, etc.). */
export function SegmentedControl<T extends string>({
  segments,
  value,
  onChange,
  style,
  accessibilityLabel,
}: SegmentedControlProps<T>) {
  const { colors, isDark } = useTheme();
  const [width, setWidth] = useState(0);
  const index = Math.max(0, segments.findIndex((s) => s.value === value));
  const segmentWidth = width > 0 ? (width - PAD * 2) / segments.length : 0;
  const x = useSharedValue(0);

  useEffect(() => {
    x.value = withSpring(index * segmentWidth, motion.spring.snappy);
  }, [index, segmentWidth, x]);

  const thumb = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
      style={[
        {
          flexDirection: 'row',
          padding: PAD,
          borderRadius: radii.pill,
          backgroundColor: colors.surfaceMuted,
          borderWidth: 1,
          borderColor: colors.border,
        },
        style,
      ]}
    >
      {segmentWidth > 0 && (
        <Animated.View
          style={[
            {
              position: 'absolute',
              top: PAD,
              bottom: PAD,
              left: PAD,
              width: segmentWidth,
              borderRadius: radii.pill,
              backgroundColor: isDark ? colors.surfacePressed : colors.surface,
              shadowColor: colors.shadow,
              shadowOpacity: isDark ? 0 : 0.08,
              shadowRadius: 4,
              shadowOffset: { width: 0, height: 1 },
              elevation: isDark ? 0 : 1,
            },
            thumb,
          ]}
        />
      )}
      {segments.map((segment) => {
        const selected = segment.value === value;
        return (
          <Pressable
            key={segment.value}
            accessibilityRole="tab"
            accessibilityState={{ selected, disabled: segment.disabled }}
            disabled={segment.disabled}
            onPress={() => {
              if (selected) return;
              Haptics.selectionAsync().catch(() => undefined);
              onChange(segment.value);
            }}
            style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: spacing.sm, opacity: segment.disabled ? 0.4 : 1 }}
          >
            <Text variant="subhead" color={selected ? 'textPrimary' : 'textSecondary'}>
              {segment.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
