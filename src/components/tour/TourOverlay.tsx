import * as Haptics from 'expo-haptics';
import { usePathname } from 'expo-router';
import { Sparkles } from 'lucide-react-native';
import { useEffect, useMemo } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path, Rect } from 'react-native-svg';

import { Button, Text } from '@/components/ui';
import { useDeviceSettingsStore } from '@/stores/deviceSettingsStore';
import { TOUR_VERSION, useTourStore, type TargetRect } from '@/stores/tourStore';
import { elevation, radii, spacing, useTheme, zIndex } from '@/theme';

import { TOUR_STEPS, type TourStep } from './tourSteps';

const PAD = 8;
const CARD_MAX_WIDTH = 360;

/** Full-screen rect with a rounded-rect hole (even-odd fill) = spotlight. */
function spotlightPath(w: number, h: number, r: TargetRect): string {
  const x = Math.max(4, r.x - PAD);
  const y = Math.max(4, r.y - PAD);
  const rw = Math.min(w - x - 4, r.width + PAD * 2);
  const rh = r.height + PAD * 2;
  const rad = Math.min(18, rh / 2, rw / 2);
  return [
    `M0 0H${w}V${h}H0Z`,
    `M${x + rad} ${y}H${x + rw - rad}A${rad} ${rad} 0 0 1 ${x + rw} ${y + rad}`,
    `V${y + rh - rad}A${rad} ${rad} 0 0 1 ${x + rw - rad} ${y + rh}`,
    `H${x + rad}A${rad} ${rad} 0 0 1 ${x} ${y + rh - rad}`,
    `V${y + rad}A${rad} ${rad} 0 0 1 ${x + rad} ${y}Z`,
  ].join('');
}

/**
 * Guided tour for first-time users: dims the app, spotlights one feature at a
 * time with an explanation, Back / Next, and "Skip tour" on every step.
 * Mounted once in the tabs layout; starts automatically on Home until the
 * user finishes or skips it.
 */
export function TourOverlay() {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const pathname = usePathname();
  const hydrated = useTourStore((s) => s.hydrated);
  const seenVersion = useTourStore((s) => s.seenVersion);
  const running = useTourStore((s) => s.running);
  const stepIndex = useTourStore((s) => s.stepIndex);
  const targets = useTourStore((s) => s.targets);
  const appLocked = useDeviceSettingsStore((s) => s.appLocked);

  // Steps whose targets exist right now (e.g. no "Personal/Family" toggle without a household).
  const steps = useMemo<TourStep[]>(
    () => TOUR_STEPS.filter((s) => !s.optional || (s.target && targets[s.target])),
    [targets],
  );

  // Auto-start on Home for anyone who hasn't seen this tour version.
  useEffect(() => {
    if (!hydrated || running || appLocked || seenVersion >= TOUR_VERSION || pathname !== '/') return;
    const t = setTimeout(() => useTourStore.getState().start(), 900);
    return () => clearTimeout(t);
  }, [hydrated, running, appLocked, seenVersion, pathname]);

  // Leaving Home mid-tour (e.g. a deep link) pauses it until the next visit.
  useEffect(() => {
    if (running && pathname !== '/') useTourStore.setState({ running: false, stepIndex: 0 });
  }, [running, pathname]);

  if (!running) return null;
  const index = Math.min(stepIndex, steps.length - 1);
  const step = steps[index];
  if (!step) return null;
  const rect = step.target ? targets[step.target] : undefined;
  // Target not measured yet: wait for it rather than pointing at nothing.
  if (step.target && !rect) return null;

  const isFirst = index === 0;
  const isLast = index === steps.length - 1;
  const finish = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    useTourStore.getState().finish();
  };
  const next = () => {
    Haptics.selectionAsync().catch(() => undefined);
    if (isLast) finish();
    else useTourStore.getState().goTo(index + 1);
  };
  const back = () => useTourStore.getState().goTo(Math.max(0, index - 1));

  // Card goes below the spotlight when there's room, otherwise above it.
  const cardWidth = Math.min(CARD_MAX_WIDTH, width - spacing.xl * 2);
  let cardStyle: object;
  if (!rect) {
    cardStyle = { top: height * 0.28, left: (width - cardWidth) / 2 };
  } else {
    const below = rect.y + rect.height + PAD + spacing.md;
    const spaceBelow = height - below - insets.bottom;
    const left = Math.min(Math.max(spacing.xl, rect.x + rect.width / 2 - cardWidth / 2), width - cardWidth - spacing.xl);
    cardStyle = spaceBelow > 220 ? { top: below, left } : { bottom: height - (rect.y - PAD - spacing.md), left };
  }

  return (
    <View style={[StyleSheet.absoluteFill, { zIndex: zIndex.modal }]} accessibilityViewIsModal>
      <Animated.View entering={FadeIn.duration(220)} style={StyleSheet.absoluteFill}>
        <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
          {rect ? (
            <Path d={spotlightPath(width, height, rect)} fill={isDark ? 'rgba(3,6,12,0.78)' : 'rgba(15,23,42,0.62)'} fillRule="evenodd" />
          ) : (
            <Rect x={0} y={0} width={width} height={height} fill={isDark ? 'rgba(3,6,12,0.78)' : 'rgba(15,23,42,0.62)'} />
          )}
        </Svg>
      </Animated.View>
      {/* Swallow taps so the app underneath can't be used mid-tour. */}
      <Pressable style={StyleSheet.absoluteFill} onPress={next} accessibilityElementsHidden importantForAccessibility="no" />

      <Animated.View
        key={step.id}
        entering={FadeIn.duration(200)}
        exiting={FadeOut.duration(120)}
        style={[
          {
            position: 'absolute',
            width: cardWidth,
            padding: spacing.xl,
            borderRadius: radii.lg,
            backgroundColor: colors.surface,
            borderWidth: 1,
            borderColor: colors.borderStrong,
            gap: spacing.md,
            ...elevation(3, isDark, colors.shadow),
          },
          cardStyle,
        ]}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Sparkles size={16} color={colors.accent} />
          <Text variant="overline" color="accent" style={{ flex: 1 }}>
            {isFirst ? 'Quick tour' : isLast ? 'All done' : `Step ${index} of ${steps.length - 2}`}
          </Text>
          {!isLast ? (
            <Pressable onPress={finish} hitSlop={12} accessibilityRole="button" accessibilityLabel="Skip tour">
              <Text variant="subhead" color="textSecondary">
                Skip tour
              </Text>
            </Pressable>
          ) : null}
        </View>
        <Text variant="h3" accessibilityRole="header" accessibilityLiveRegion="polite">
          {step.title}
        </Text>
        <Text variant="callout" color="textSecondary">
          {step.body}
        </Text>

        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: spacing.xs }} accessibilityElementsHidden>
          {steps.map((s, i) => (
            <View
              key={s.id}
              style={{ width: i === index ? 16 : 6, height: 6, borderRadius: 3, backgroundColor: i === index ? colors.accent : colors.surfacePressed }}
            />
          ))}
        </View>

        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          {isFirst ? (
            <Button label="Skip" variant="secondary" size="md" onPress={finish} style={{ flex: 1 }} />
          ) : (
            <Button label="Back" variant="secondary" size="md" onPress={back} style={{ flex: 1 }} />
          )}
          <Button label={isFirst ? 'Start tour' : isLast ? 'Get started' : 'Next'} size="md" onPress={next} style={{ flex: 1.4 }} />
        </View>
      </Animated.View>
    </View>
  );
}
