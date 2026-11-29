import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { useTheme } from '@/theme';

const BARS = 32;
const MAX_HEIGHT = 56;

function Bar({ index, level, clock, active, color }: { index: number; level: SharedValue<number>; clock: SharedValue<number>; active: boolean; color: string }) {
  // Taller in the middle, like a voice envelope.
  const envelope = 0.35 + 0.65 * Math.sin((Math.PI * (index + 0.5)) / BARS);
  const style = useAnimatedStyle(() => {
    const phase = Math.sin(2 * Math.PI * (clock.value + index / BARS) * 2);
    const energy = active ? Math.max(0.08, level.value) : 0.04;
    const h = 4 + MAX_HEIGHT * envelope * energy * (0.6 + 0.4 * phase);
    return { height: h, opacity: 0.45 + 0.55 * Math.min(1, energy * 1.6) };
  });
  return <Animated.View style={[{ width: 4, borderRadius: 2, backgroundColor: color }, style]} />;
}

/** Live microphone waveform driven by the recognizer's volume events. */
export function VoiceWaveform({ level, active }: { level: SharedValue<number>; active: boolean }) {
  const { colors } = useTheme();
  const clock = useSharedValue(0);

  useEffect(() => {
    clock.value = withRepeat(withTiming(1, { duration: 1600, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(clock);
  }, [clock]);

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ height: MAX_HEIGHT + 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 3 }}
    >
      {Array.from({ length: BARS }, (_, i) => (
        <Bar key={i} index={i} level={level} clock={clock} active={active} color={i % 2 === 0 ? colors.accent : colors.accentSecondary} />
      ))}
    </View>
  );
}
