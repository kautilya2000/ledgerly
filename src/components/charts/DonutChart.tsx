import { useEffect, type ReactNode } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, G } from 'react-native-svg';

import { motion, useTheme } from '@/theme';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export interface DonutSegment {
  key: string;
  value: number;
  color: string;
}

export interface DonutChartProps {
  segments: DonutSegment[];
  size?: number;
  thickness?: number;
  /** Key of the highlighted segment; others dim. */
  activeKey?: string | null;
  children?: ReactNode;
}

function Segment({
  circumference,
  radius,
  center,
  thickness,
  start,
  length,
  color,
  progress,
  dimmed,
}: {
  circumference: number;
  radius: number;
  center: number;
  thickness: number;
  start: number;
  length: number;
  color: string;
  progress: SharedValue<number>;
  dimmed: boolean;
}) {
  // A small gap between segments reads cleaner than butted arcs.
  const gap = Math.min(2, length / 2);
  const animatedProps = useAnimatedProps(() => {
    const visible = Math.max(0, Math.min(length - gap, circumference * progress.value - start));
    return { strokeDasharray: [visible, circumference] };
  });
  return (
    <AnimatedCircle
      cx={center}
      cy={center}
      r={radius}
      stroke={color}
      strokeWidth={thickness}
      strokeLinecap="butt"
      fill="none"
      opacity={dimmed ? 0.25 : 1}
      strokeDashoffset={-start}
      animatedProps={animatedProps}
    />
  );
}

/** Animated donut that sweeps in clockwise from 12 o'clock. */
export function DonutChart({ segments, size = 200, thickness = 22, activeKey = null, children }: DonutChartProps) {
  const { colors } = useTheme();
  const progress = useSharedValue(0);
  const radius = (size - thickness) / 2;
  const center = size / 2;
  const circumference = 2 * Math.PI * radius;
  const total = segments.reduce((sum, s) => sum + Math.max(0, s.value), 0);
  const signature = segments.map((s) => `${s.key}:${s.value}`).join('|');

  useEffect(() => {
    progress.value = 0;
    progress.value = withTiming(1, { duration: motion.duration.chart, easing: Easing.out(Easing.cubic) });
  }, [signature, progress]);

  let offset = 0;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Circle cx={center} cy={center} r={radius} stroke={colors.surfaceMuted} strokeWidth={thickness} fill="none" />
        <G rotation={-90} origin={`${center}, ${center}`}>
          {total > 0
            ? segments.map((s) => {
                const length = (Math.max(0, s.value) / total) * circumference;
                const start = offset;
                offset += length;
                return (
                  <Segment
                    key={s.key}
                    circumference={circumference}
                    radius={radius}
                    center={center}
                    thickness={thickness}
                    start={start}
                    length={length}
                    color={s.color}
                    progress={progress}
                    dimmed={activeKey !== null && activeKey !== s.key}
                  />
                );
              })
            : null}
        </G>
      </Svg>
      {children}
    </View>
  );
}
