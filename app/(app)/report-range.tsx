import DateTimePicker, { DateTimePickerAndroid, type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { differenceInCalendarDays, startOfYear, subMonths } from 'date-fns';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { CalendarDays, Share2 } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Chip, InlineMessage, Text } from '@/components/ui';
import { useLedgerScope } from '@/hooks/useLedgerScope';
import { useStatementContext } from '@/hooks/useStatementContext';
import { toAppError } from '@/services/errors';
import { ensureStatementFile, reportLabel, shareStatement } from '@/services/statements';
import { useActiveHousehold } from '@/stores/householdStore';
import { useStatementStore } from '@/stores/statementStore';
import { layout, radii, spacing, useTheme } from '@/theme';
import type { DateRange } from '@/types/domain';
import { formatShortDate, formatStatementPeriod, fromDateString, monthRange, toDateString } from '@/utils/date';

type Preset = 'this-month' | 'last-month' | 'last-3' | 'ytd' | 'custom';

function presetRange(preset: Exclude<Preset, 'custom'>, now = new Date()): DateRange {
  const todayStr = toDateString(now);
  switch (preset) {
    case 'this-month':
      return { start: monthRange(now).start, end: todayStr };
    case 'last-month':
      return monthRange(subMonths(now, 1));
    case 'last-3':
      return { start: monthRange(subMonths(now, 2)).start, end: todayStr };
    case 'ytd':
      return { start: toDateString(startOfYear(now)), end: todayStr };
  }
}

function DateButton({ label, value, onChange, min, max }: { label: string; value: string; onChange: (v: string) => void; min?: string; max?: string }) {
  const { colors, isDark } = useTheme();
  const [open, setOpen] = useState(false);
  const pick = () => {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: fromDateString(value),
        mode: 'date',
        minimumDate: min ? fromDateString(min) : undefined,
        maximumDate: max ? fromDateString(max) : new Date(),
        onChange: (e: DateTimePickerEvent, d?: Date) => e.type === 'set' && d && onChange(toDateString(d)),
      });
    } else setOpen((o) => !o);
  };
  return (
    <View style={{ gap: spacing.xs, flex: 1 }}>
      <Text variant="subhead" color="textSecondary">
        {label}
      </Text>
      <Pressable
        onPress={pick}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${formatShortDate(value)}`}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          minHeight: 52,
          paddingHorizontal: spacing.lg,
          borderRadius: radii.md,
          borderWidth: open ? 1.5 : 1,
          borderColor: open ? colors.inputBorderFocused : colors.inputBorder,
          backgroundColor: colors.inputBackground,
        }}
      >
        <CalendarDays size={18} color={colors.textTertiary} />
        <Text variant="body">{formatShortDate(value)}</Text>
      </Pressable>
      {Platform.OS === 'ios' && open ? (
        <DateTimePicker
          value={fromDateString(value)}
          mode="date"
          display="inline"
          minimumDate={min ? fromDateString(min) : undefined}
          maximumDate={max ? fromDateString(max) : new Date()}
          themeVariant={isDark ? 'dark' : 'light'}
          accentColor={colors.accent}
          onChange={(_e: DateTimePickerEvent, d?: Date) => d && onChange(toDateString(d))}
        />
      ) : null}
    </View>
  );
}

/** "Generate Custom Date Range PDF" sheet. */
export default function ReportRangeScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const ctx = useStatementContext();
  const { isFamily } = useLedgerScope();
  const household = useActiveHousehold();
  const [preset, setPreset] = useState<Preset>('last-month');
  const [range, setRange] = useState<DateRange>(presetRange('last-month'));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const days = differenceInCalendarDays(fromDateString(range.end), fromDateString(range.start)) + 1;

  const choose = (p: Exclude<Preset, 'custom'>) => {
    setPreset(p);
    setRange(presetRange(p));
  };

  const generate = async () => {
    if (!ctx) return;
    setBusy(true);
    setError(null);
    try {
      const report = await useStatementStore.getState().generate(ctx, range, false);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      const file = await ensureStatementFile(ctx, report);
      router.back();
      await shareStatement(file, reportLabel(report));
    } catch (e) {
      setError(toAppError(e).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={{ padding: layout.screenPaddingX, paddingBottom: insets.bottom + spacing.huge, gap: spacing.xl }}
    >
      <Text variant="callout" color="textSecondary">
        Creates a PDF {isFamily && household ? `for ${household.name}` : 'of your personal ledger'} with totals, a category breakdown and every
        transaction in the range, then opens the share sheet.
      </Text>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        <Chip label="This month" selected={preset === 'this-month'} onPress={() => choose('this-month')} />
        <Chip label="Last month" selected={preset === 'last-month'} onPress={() => choose('last-month')} />
        <Chip label="Last 3 months" selected={preset === 'last-3'} onPress={() => choose('last-3')} />
        <Chip label="Year to date" selected={preset === 'ytd'} onPress={() => choose('ytd')} />
      </View>

      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        <DateButton
          label="From"
          value={range.start}
          max={range.end}
          onChange={(start) => {
            setPreset('custom');
            setRange((r) => ({ ...r, start }));
          }}
        />
        <DateButton
          label="To"
          value={range.end}
          min={range.start}
          onChange={(end) => {
            setPreset('custom');
            setRange((r) => ({ ...r, end }));
          }}
        />
      </View>

      <Text variant="caption" color="textSecondary">
        {formatStatementPeriod(range)} · {days} {days === 1 ? 'day' : 'days'}
      </Text>

      {error ? <InlineMessage tone="error" message={error} /> : null}

      <Button
        label="Generate & share PDF"
        icon={busy ? undefined : <Share2 size={18} color={colors.textOnAccent} />}
        loading={busy}
        disabled={!ctx || range.start > range.end}
        onPress={() => void generate()}
        fullWidth
      />
    </ScrollView>
  );
}
