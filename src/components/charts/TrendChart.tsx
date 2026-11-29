import * as Haptics from 'expo-haptics';
import { format } from 'date-fns';
import { useEffect, useState } from 'react';
import { Pressable, View, type LayoutChangeEvent } from 'react-native';
import Animated, { Easing, useAnimatedProps, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Line, Rect } from 'react-native-svg';

import { Text } from '@/components/ui';
import type { TrendPoint } from '@/services/analytics';
import { motion, spacing, useTheme } from '@/theme';
import { formatMoney } from '@/utils/currency';
import { fromDateString } from '@/utils/date';

const AnimatedRect = Animated.createAnimatedComponent(Rect);
const CHART_HEIGHT = 150;
const BAR_GAP = 3;

function Bar({ x, width, height, color, progress, delay }: { x: number; width: number; height: number; color: string; progress: SharedValue<number>; delay: number }) {
  const props = useAnimatedProps(() => {
    const h = height * Math.min(1, Math.max(0, progress.value * 1.15 - delay));
    return { y: CHART_HEIGHT - h, height: h };
  });
  return <AnimatedRect x={x} width={width} rx={Math.min(4, width / 2)} fill={color} animatedProps={props} />;
}

export interface TrendChartProps {
  points: TrendPoint[];
  currency: string;
}

/** Grouped income (green) vs expense (rose) bars per month. Tap a month for exact values. */
export function TrendChart({ points, currency }: TrendChartProps) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const progress = useSharedValue(0);
  const signature = points.map((p) => `${p.month}:${p.credit}:${p.debit}`).join('|');

  useEffect(() => {
    progress.value = 0;
    progress.value = withDelay(80, withTiming(1, { duration: motion.duration.chart, easing: Easing.out(Easing.cubic) }));
    setSelected(points.length > 0 ? points.length - 1 : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  const max = Math.max(1, ...points.flatMap((p) => [p.credit, p.debit]));
  const slot = points.length > 0 ? width / points.length : 0;
  const barWidth = Math.max(4, Math.min(18, (slot - spacing.md) / 2 - BAR_GAP / 2));
  const active = selected !== null ? points[selected] : undefined;

  return (
    <View style={{ gap: spacing.md }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', minHeight: 40 }}>
        {active ? (
          <>
            <View>
              <Text variant="caption" color="textSecondary">
                {format(fromDateString(active.month), 'MMMM yyyy')}
              </Text>
              <Text variant="captionMoney" color={active.credit - active.debit >= 0 ? 'credit' : 'debit'}>
                Net {formatMoney(active.credit - active.debit, { currency })}
              </Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text variant="captionMoney" color="credit">
                {formatMoney(active.credit, { currency, sign: 'credit' })}
              </Text>
              <Text variant="captionMoney" color="debit">
                {formatMoney(active.debit, { currency, sign: 'debit' })}
              </Text>
            </View>
          </>
        ) : null}
      </View>

      <View onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)} style={{ height: CHART_HEIGHT }}>
        {width > 0 ? (
          <Svg width={width} height={CHART_HEIGHT}>
            {[0.25, 0.5, 0.75].map((f) => (
              <Line key={f} x1={0} x2={width} y1={CHART_HEIGHT * f} y2={CHART_HEIGHT * f} stroke={colors.divider} strokeWidth={1} />
            ))}
            <Line x1={0} x2={width} y1={CHART_HEIGHT - 0.5} y2={CHART_HEIGHT - 0.5} stroke={colors.border} strokeWidth={1} />
            {points.map((p, i) => {
              const cx = slot * i + slot / 2;
              const dim = selected !== null && selected !== i;
              return (
                <Bar
                  key={`${p.month}-c`}
                  x={cx - barWidth - BAR_GAP / 2}
                  width={barWidth}
                  height={(p.credit / max) * (CHART_HEIGHT - 8)}
                  color={dim ? colors.creditSurface : colors.credit}
                  progress={progress}
                  delay={i * 0.03}
                />
              );
            })}
            {points.map((p, i) => {
              const cx = slot * i + slot / 2;
              const dim = selected !== null && selected !== i;
              return (
                <Bar
                  key={`${p.month}-d`}
                  x={cx + BAR_GAP / 2}
                  width={barWidth}
                  height={(p.debit / max) * (CHART_HEIGHT - 8)}
                  color={dim ? colors.debitSurface : colors.debit}
                  progress={progress}
                  delay={i * 0.03}
                />
              );
            })}
          </Svg>
        ) : null}
        {/* Tap targets per month */}
        <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, flexDirection: 'row' }}>
          {points.map((p, i) => (
            <Pressable
              key={p.month}
              style={{ flex: 1 }}
              accessibilityRole="button"
              accessibilityLabel={`${format(fromDateString(p.month), 'MMMM')}: income ${formatMoney(p.credit, { currency })}, expenses ${formatMoney(p.debit, { currency })}`}
              onPress={() => {
                Haptics.selectionAsync().catch(() => undefined);
                setSelected(i);
              }}
            />
          ))}
        </View>
      </View>

      <View style={{ flexDirection: 'row' }}>
        {points.map((p, i) => (
          <Text key={p.month} variant="caption" color={selected === i ? 'textPrimary' : 'textTertiary'} align="center" style={{ flex: 1 }}>
            {format(fromDateString(p.month), 'MMM')}
          </Text>
        ))}
      </View>
    </View>
  );
}
