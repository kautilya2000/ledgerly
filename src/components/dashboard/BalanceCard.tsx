import { LinearGradient } from 'expo-linear-gradient';
import { ArrowDownLeft, ArrowUpRight } from 'lucide-react-native';
import { View } from 'react-native';

import { Money, ProgressBar, Text } from '@/components/ui';
import { elevation, radii, spacing, useTheme } from '@/theme';
import type { PeriodSummary } from '@/types/domain';
import { formatMonthYear } from '@/utils/date';

export interface BalanceCardProps {
  summary: PeriodSummary | null;
  /** First day of the month `summary` covers. */
  month: string | null;
  currency: string;
  scopeLabel: string;
}

/** Hero card: net balance, this month's salary credited vs debit spent, savings rate. */
export function BalanceCard({ summary, month, currency, scopeLabel }: BalanceCardProps) {
  const theme = useTheme();
  const { colors } = theme;
  const credit = summary?.totalCredit ?? 0;
  const debit = summary?.totalDebit ?? 0;
  const savingsRate = summary?.savingsRate ?? 0;
  const spentShare = credit > 0 ? debit / credit : debit > 0 ? 1 : 0;
  // Text on the gradient stays light in both themes.
  const onHero = '#F8FAFC';
  const onHeroMuted = 'rgba(248,250,252,0.68)';

  return (
    <LinearGradient
      colors={colors.heroGradient}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{
        borderRadius: radii.xl,
        padding: spacing.xxl,
        gap: spacing.xl,
        borderWidth: 1,
        borderColor: 'rgba(148,163,184,0.16)',
        ...elevation(2, theme.isDark, colors.shadow),
      }}
    >
      <View style={{ gap: spacing.xs }}>
        <Text variant="overline" style={{ color: onHeroMuted }}>
          Net balance · {scopeLabel}
        </Text>
        {summary ? (
          <Money amount={summary.closingBalance} currency={currency} size="display" style={{ color: onHero }} />
        ) : (
          <View style={{ height: 52, width: 200, borderRadius: radii.sm, backgroundColor: 'rgba(255,255,255,0.08)' }} />
        )}
      </View>

      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        <View style={{ flex: 1, gap: spacing.xs, padding: spacing.md, borderRadius: radii.md, backgroundColor: 'rgba(16,185,129,0.14)' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
            <ArrowDownLeft size={14} color={colors.credit} />
            <Text variant="caption" style={{ color: onHeroMuted }}>
              Salary credited
            </Text>
          </View>
          <Money amount={credit} currency={currency} type="credit" size="title" style={{ fontSize: 20 }} />
        </View>
        <View style={{ flex: 1, gap: spacing.xs, padding: spacing.md, borderRadius: radii.md, backgroundColor: 'rgba(244,63,94,0.14)' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
            <ArrowUpRight size={14} color={colors.debit} />
            <Text variant="caption" style={{ color: onHeroMuted }}>
              Debit spent
            </Text>
          </View>
          <Money amount={debit} currency={currency} type="debit" size="title" style={{ fontSize: 20 }} />
        </View>
      </View>

      <View style={{ gap: spacing.md }}>
        <View style={{ gap: spacing.xs }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text variant="caption" style={{ color: onHeroMuted }}>
              Savings rate · {formatMonthYear(month ?? new Date())}
            </Text>
            <Text variant="captionMoney" style={{ color: savingsRate >= 0 ? colors.creditMuted : colors.debitMuted }}>
              {savingsRate.toFixed(1)}%
            </Text>
          </View>
          <ProgressBar progress={savingsRate / 100} color={colors.credit} trackColor="rgba(255,255,255,0.1)" />
        </View>
        <View style={{ gap: spacing.xs }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text variant="caption" style={{ color: onHeroMuted }}>
              Spent of income
            </Text>
            <Text variant="captionMoney" style={{ color: spentShare > 1 ? colors.debitMuted : onHeroMuted }}>
              {credit > 0 ? `${Math.round(spentShare * 100)}%` : '—'}
            </Text>
          </View>
          <ProgressBar progress={spentShare} color={spentShare > 0.9 ? colors.debit : colors.warning} trackColor="rgba(255,255,255,0.1)" delay={120} />
        </View>
      </View>
    </LinearGradient>
  );
}
