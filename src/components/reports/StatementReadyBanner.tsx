import { LinearGradient } from 'expo-linear-gradient';
import { FileCheck2, Share2, X } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import Animated, { FadeInDown, FadeOutUp } from 'react-native-reanimated';

import { Button, Text } from '@/components/ui';
import { useStatementActions } from '@/hooks/useStatementActions';
import { useStatementStore } from '@/stores/statementStore';
import { layout, radii, spacing, useTheme } from '@/theme';
import { formatMonthYear } from '@/utils/date';

/**
 * Home banner after the 1st-of-month automation created a statement:
 * "Your November 2026 Family Financial Report is Ready".
 */
export function StatementReadyBanner() {
  const { colors } = useTheme();
  const announced = useStatementStore((s) => s.announced);
  const dismissed = useStatementStore((s) => s.dismissed);
  const dismiss = useStatementStore((s) => s.dismiss);
  const actions = useStatementActions();

  // Prefer the family statement when both were generated.
  const visible = announced.filter((r) => !dismissed.includes(r.id));
  const report = visible.find((r) => r.scope === 'household') ?? visible[0];
  if (!report) return null;

  const kind = report.scope === 'household' ? 'Family' : 'Personal';
  const busy = actions.busy?.id === report.id ? actions.busy.action : null;

  return (
    <Animated.View entering={FadeInDown.springify().damping(18)} exiting={FadeOutUp.duration(160)}>
      <LinearGradient
        colors={[colors.accent, colors.credit]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ borderRadius: radii.lg, padding: 1.5 }}
      >
        <View style={{ borderRadius: radii.lg - 1.5, backgroundColor: colors.surface, padding: spacing.lg, gap: spacing.md }}>
          <View style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' }}>
            <View style={{ width: 40, height: 40, borderRadius: radii.md, backgroundColor: colors.creditSurface, alignItems: 'center', justifyContent: 'center' }}>
              <FileCheck2 size={20} color={colors.credit} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="bodyStrong" accessibilityRole="header">
                Your {formatMonthYear(report.period_start)} {kind} Financial Report is Ready
              </Text>
              <Text variant="caption" color="textSecondary">
                Saved on this device. Share it with your family in one tap.
              </Text>
            </View>
            <Pressable onPress={() => dismiss(report.id)} hitSlop={layout.hitSlop} accessibilityRole="button" accessibilityLabel="Dismiss">
              <X size={18} color={colors.textTertiary} />
            </Pressable>
          </View>
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Button
              label="Share with Family"
              size="md"
              icon={busy === 'share' ? undefined : <Share2 size={16} color={colors.textOnAccent} />}
              loading={busy === 'share'}
              onPress={() => void actions.share(report)}
              style={{ flex: 1.3 }}
            />
            <Button label="View" size="md" variant="secondary" loading={busy === 'preview'} onPress={() => void actions.preview(report)} style={{ flex: 1 }} />
          </View>
        </View>
      </LinearGradient>
    </Animated.View>
  );
}
