import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { motion, radii, useTheme } from '@/theme';

export interface ProgressBarProps {
  /** 0–1; values outside are clamped. */
  progress: number;
  color: string;
  height?: number;
  delay?: number;
  trackColor?: string;
}

/** Bar that animates from its previous value to the new one. */
export function ProgressBar({ progress, color, height = 8, delay = 0, trackColor }: ProgressBarProps) {
  const { colors } = useTheme();
  const value = useSharedValue(0);
  const clamped = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));

  useEffect(() => {
    value.value = withDelay(delay, withTiming(clamped, { duration: motion.duration.chart, easing: Easing.out(Easing.cubic) }));
  }, [clamped, delay, value]);

  const fill = useAnimatedStyle(() => ({ width: `${value.value * 100}%` }));

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(clamped * 100) }}
      style={{ height, borderRadius: radii.pill, backgroundColor: trackColor ?? colors.surfacePressed, overflow: 'hidden' }}
    >
      <Animated.View style={[{ height, borderRadius: radii.pill, backgroundColor: color }, fill]} />
    </View>
  );
}
