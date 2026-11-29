import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { Mic } from 'lucide-react-native';
import { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { layout, motion, useTheme } from '@/theme';

export interface JarvisOrbProps {
  onPress: () => void;
  onLongPress: () => void;
  /** Stronger pulse while hands-free listening is on (Phase 4). */
  listening?: boolean;
  size?: number;
}

/** Glowing center button of the tab bar. */
export function JarvisOrb({ onPress, onLongPress, listening = false, size = layout.fabSize }: JarvisOrbProps) {
  const { colors } = useTheme();
  const glow = useSharedValue(0);
  const scale = useSharedValue(1);

  useEffect(() => {
    glow.value = withRepeat(
      withSequence(
        withTiming(1, { duration: listening ? 700 : 1800, easing: Easing.inOut(Easing.sin) }),
        withTiming(0, { duration: listening ? 700 : 1800, easing: Easing.inOut(Easing.sin) }),
      ),
      -1,
    );
  }, [glow, listening]);

  const halo = useAnimatedStyle(() => ({
    opacity: 0.35 + glow.value * 0.4,
    transform: [{ scale: 1 + glow.value * (listening ? 0.28 : 0.14) }],
  }));
  const body = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View
        pointerEvents="none"
        style={[
          { position: 'absolute', width: size, height: size, borderRadius: size / 2, backgroundColor: colors.accentGlow },
          halo,
        ]}
      />
      <Pressable
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
          onPress();
        }}
        onLongPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => undefined);
          onLongPress();
        }}
        delayLongPress={350}
        onPressIn={() => {
          scale.value = withSpring(0.92, motion.spring.snappy);
        }}
        onPressOut={() => {
          scale.value = withSpring(1, motion.spring.bouncy);
        }}
        accessibilityRole="button"
        accessibilityLabel="Jarvis"
        accessibilityHint="Tap to log by voice. Long-press to add an entry manually."
      >
        <Animated.View style={body}>
          <LinearGradient
            colors={colors.jarvisGradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              width: size - 8,
              height: size - 8,
              borderRadius: size / 2,
              alignItems: 'center',
              justifyContent: 'center',
              borderWidth: 2,
              borderColor: 'rgba(255,255,255,0.22)',
            }}
          >
            <Mic size={26} color="#FFFFFF" strokeWidth={2.4} />
          </LinearGradient>
        </Animated.View>
      </Pressable>
    </View>
  );
}
