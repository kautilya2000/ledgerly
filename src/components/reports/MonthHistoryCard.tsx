import { router } from 'expo-router';
import { CalendarDays, ChevronDown } from 'lucide-react-native';
import { useState } from 'react';

import { Card, ListRow, Text } from '@/components/ui';
import type { MonthHistoryRow } from '@/domain/monthHistory';
import { spacing, useTheme } from '@/theme';
import { formatMoney } from '@/utils/currency';
import { formatMonthYear } from '@/utils/date';

/** Shown before "Show all": half a year. */
const FIRST = 6;

/** One row per month with entries; tapping it opens that month's history. */
export function MonthHistoryCard({ months, currency }: { months: MonthHistoryRow[]; currency: string }) {
  const { colors } = useTheme();
  const [all, setAll] = useState(false);
  const shown = all ? months : months.slice(0, FIRST);
  const more = months.length - shown.length;

  if (months.length === 0) {
    return (
      <Card>
        <Text variant="caption" color="textSecondary" align="center" style={{ paddingVertical: spacing.sm }}>
          Each month you log something appears here, and stays here after the month ends.
        </Text>
      </Card>
    );
  }

  return (
    <Card padding="none">
      {shown.map((m, i) => (
        <ListRow
          key={m.key}
          title={m.isCurrent ? `${formatMonthYear(m.start)} (so far)` : formatMonthYear(m.start)}
          subtitle={`Income ${formatMoney(m.credit, { currency })} · Spent ${formatMoney(m.debit, { currency })}`}
          icon={<CalendarDays size={18} color={colors.accent} />}
          onPress={() => router.push({ pathname: '/transactions', params: { month: m.key } })}
          isLast={more === 0 && i === shown.length - 1}
        />
      ))}
      {more > 0 ? (
        <ListRow
          title={`Show all ${months.length} months`}
          icon={<ChevronDown size={18} color={colors.accent} />}
          onPress={() => setAll(true)}
          showChevron={false}
          isLast
        />
      ) : null}
    </Card>
  );
}
