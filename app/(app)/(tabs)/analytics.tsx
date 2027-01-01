import { isSameMonth } from 'date-fns';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, RefreshControl, View } from 'react-native';

import { CategoryBadge, CategoryIconEngine } from '@/components/category/CategoryIconEngine';
import { DonutChart } from '@/components/charts/DonutChart';
import { TrendChart } from '@/components/charts/TrendChart';
import { Card, InlineMessage, Money, ProgressBar, Screen, Text } from '@/components/ui';
import { resolveCategoryVisual } from '@/domain/categoryEngine';
import { useAnalytics } from '@/hooks/useAnalytics';
import { useLedgerScope } from '@/hooks/useLedgerScope';
import { useTabBarInset } from '@/hooks/useTabBarInset';
import { useActiveHousehold } from '@/stores/householdStore';
import { layout, radii, spacing, useTheme } from '@/theme';
import { formatMoney } from '@/utils/currency';
import type { DateRange } from '@/types/domain';
import { currentMonthRange, followMonth, formatMonthYear, fromDateString, shiftMonth } from '@/utils/date';

function MonthSwitcher({ label, onPrev, onNext, nextDisabled }: { label: string; onPrev: () => void; onNext: () => void; nextDisabled: boolean }) {
  const { colors } = useTheme();
  const btn = (disabled: boolean) => ({
    width: 36,
    height: 36,
    borderRadius: radii.pill,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    backgroundColor: colors.surfaceMuted,
    opacity: disabled ? 0.35 : 1,
  });
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <Pressable onPress={onPrev} hitSlop={layout.hitSlop} accessibilityRole="button" accessibilityLabel="Previous month" style={btn(false)}>
        <ChevronLeft size={20} color={colors.textPrimary} />
      </Pressable>
      <Text variant="h3" accessibilityRole="header">
        {label}
      </Text>
      <Pressable
        onPress={onNext}
        disabled={nextDisabled}
        hitSlop={layout.hitSlop}
        accessibilityRole="button"
        accessibilityLabel="Next month"
        accessibilityState={{ disabled: nextDisabled }}
        style={btn(nextDisabled)}
      >
        <ChevronRight size={20} color={colors.textPrimary} />
      </Pressable>
    </View>
  );
}

/** In place of a total that hasn’t loaded: a zero would read as a real amount. */
function UnknownFigure() {
  return (
    <Text variant="bodyMoney" color="textTertiary" accessibilityLabel="Not loaded">
      —
    </Text>
  );
}

export default function AnalyticsScreen() {
  const { colors } = useTheme();
  const bottomInset = useTabBarInset();
  const { currency, isFamily } = useLedgerScope();
  const household = useActiveHousehold();
  // null: the current month, whichever that is by now.
  const [picked, setPicked] = useState<DateRange | null>(null);
  const range = picked ?? currentMonthRange();
  const [activeSlug, setActiveSlug] = useState<string | null>(null);
  const { summary, breakdown, trend, topMerchants, loading, error, reload } = useAnalytics(range);
  const isCurrentMonth = isSameMonth(fromDateString(range.start), new Date());

  const rows = useMemo(
    () =>
      breakdown.map((row) => {
        const visual = resolveCategoryVisual({
          type: 'debit',
          categorySlug: row.slug,
          categoryName: row.name,
          categoryIcon: row.icon,
          categoryColor: row.color,
        });
        return { ...row, visual, color: colors.category[visual.hue].solid };
      }),
    [breakdown, colors],
  );
  const active = rows.find((r) => r.slug === activeSlug) ?? null;
  const spent = summary?.totalDebit ?? 0;
  /** Under a card with nothing in it: only call a month empty once its figures are in. */
  const emptyText = (noEntries: string) => (summary ? noEntries : loading ? 'Loading…' : 'Couldn’t load this month. Pull down to try again.');

  const changeMonth = (delta: number) => {
    setActiveSlug(null);
    setPicked((p) => followMonth(shiftMonth(p ?? currentMonthRange(), delta)));
  };

  return (
    <Screen bottomInset={bottomInset} refreshControl={<RefreshControl refreshing={loading && summary !== null} onRefresh={reload} tintColor={colors.accent} />}>
      <View style={{ gap: spacing.xl }}>
        <View style={{ gap: spacing.xs }}>
          <Text variant="h1" accessibilityRole="header">
            Analytics
          </Text>
          <Text variant="caption" color="textSecondary">
            {isFamily && household ? `${household.name} · shared entries` : 'Personal'}
          </Text>
        </View>

        <MonthSwitcher label={formatMonthYear(range.start)} onPrev={() => changeMonth(-1)} onNext={() => changeMonth(1)} nextDisabled={isCurrentMonth} />

        {error ? <InlineMessage tone="error" message={error} /> : null}

        {/* Month totals */}
        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          {[
            { label: 'Income', value: summary?.totalCredit, type: 'credit' as const },
            { label: 'Spent', value: summary?.totalDebit, type: 'debit' as const },
          ].map((t) => (
            <Card key={t.label} padding="md" style={{ flex: 1 }}>
              <Text variant="caption" color="textSecondary">
                {t.label}
              </Text>
              {t.value === undefined ? <UnknownFigure /> : <Money amount={t.value} currency={currency} type={t.type} size="body" compact={t.value >= 100_000} />}
            </Card>
          ))}
          <Card padding="md" style={{ flex: 1 }}>
            <Text variant="caption" color="textSecondary">
              Saved
            </Text>
            {summary ? (
              <Text variant="bodyMoney" color={summary.savingsRate >= 0 ? 'credit' : 'debit'}>
                {summary.savingsRate.toFixed(1)}%
              </Text>
            ) : (
              <UnknownFigure />
            )}
          </Card>
        </View>

        {/* Spending by category */}
        <Card padding="xl">
          <View style={{ gap: spacing.xl }}>
            <Text variant="h3">Spending by category</Text>
            {rows.length === 0 ? (
              <Text variant="callout" color="textSecondary" align="center" style={{ paddingVertical: spacing.xl }}>
                {emptyText('No expenses this month.')}
              </Text>
            ) : (
              <>
                <View style={{ alignItems: 'center' }}>
                  <DonutChart segments={rows.map((r) => ({ key: r.slug, value: r.total, color: r.color }))} activeKey={activeSlug} size={210}>
                    <View style={{ alignItems: 'center', maxWidth: 140 }}>
                      <Text variant="caption" color="textSecondary" numberOfLines={1}>
                        {active ? active.name : 'Total spent'}
                      </Text>
                      <Money amount={active ? active.total : spent} currency={currency} size="title" compact={(active ? active.total : spent) >= 100_000} />
                      {active ? (
                        <Text variant="caption" color="textSecondary">
                          {active.percentage.toFixed(1)}% · {active.count} {active.count === 1 ? 'entry' : 'entries'}
                        </Text>
                      ) : null}
                    </View>
                  </DonutChart>
                </View>
                <View style={{ gap: spacing.xs }}>
                  {rows.map((r) => {
                    const selected = r.slug === activeSlug;
                    return (
                      <Pressable
                        key={r.categoryId}
                        onPress={() => setActiveSlug(selected ? null : r.slug)}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        accessibilityLabel={`${r.name}, ${formatMoney(r.total, { currency })}, ${r.percentage.toFixed(1)} percent`}
                        style={({ pressed }) => ({
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: spacing.md,
                          padding: spacing.sm,
                          borderRadius: radii.md,
                          backgroundColor: selected || pressed ? colors.surfaceMuted : 'transparent',
                          opacity: activeSlug && !selected ? 0.55 : 1,
                        })}
                      >
                        <CategoryBadge visual={r.visual} size={36} />
                        <View style={{ flex: 1, gap: spacing.xs }}>
                          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                            <Text variant="subhead" numberOfLines={1} style={{ flexShrink: 1 }}>
                              {r.name}
                            </Text>
                            <Money amount={r.total} currency={currency} size="caption" />
                          </View>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                            <View style={{ flex: 1 }}>
                              <ProgressBar progress={r.percentage / 100} color={r.color} height={6} />
                            </View>
                            <Text variant="captionMoney" color="textSecondary" style={{ width: 46, textAlign: 'right' }}>
                              {r.percentage.toFixed(1)}%
                            </Text>
                          </View>
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              </>
            )}
          </View>
        </Card>

        {/* Trend */}
        <Card padding="xl">
          <View style={{ gap: spacing.lg }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text variant="h3">Income vs expenses</Text>
              <View style={{ flexDirection: 'row', gap: spacing.md }}>
                {[
                  { label: 'Income', color: colors.credit },
                  { label: 'Spent', color: colors.debit },
                ].map((l) => (
                  <View key={l.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: l.color }} />
                    <Text variant="caption" color="textSecondary">
                      {l.label}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
            <TrendChart points={trend} currency={currency} />
          </View>
        </Card>

        {/* Top merchants */}
        <Card padding="none">
          <View style={{ padding: spacing.xl, paddingBottom: spacing.sm }}>
            <Text variant="h3">Top merchants</Text>
          </View>
          {topMerchants.length === 0 ? (
            <Text variant="callout" color="textSecondary" align="center" style={{ padding: spacing.xl }}>
              {emptyText('No merchant spending this month.')}
            </Text>
          ) : (
            topMerchants.map((m, i) => (
              <View
                key={`${m.merchant}-${i}`}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing.md,
                  paddingHorizontal: spacing.xl,
                  paddingVertical: spacing.md,
                  borderTopWidth: 1,
                  borderTopColor: colors.divider,
                }}
              >
                <Text variant="captionMoney" color="textTertiary" style={{ width: 16 }}>
                  {i + 1}
                </Text>
                <CategoryIconEngine type="debit" categorySlug={m.categorySlug} merchant={m.merchant} merchantDomain={m.domain} size={38} />
                <View style={{ flex: 1 }}>
                  <Text variant="callout" numberOfLines={1}>
                    {m.merchant}
                  </Text>
                  <Text variant="caption" color="textSecondary">
                    {m.count} {m.count === 1 ? 'visit' : 'visits'}
                  </Text>
                </View>
                <Money amount={m.total} currency={currency} type="debit" />
              </View>
            ))
          )}
        </Card>
      </View>
    </Screen>
  );
}
