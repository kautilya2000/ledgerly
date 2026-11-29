import DateTimePicker, { DateTimePickerAndroid, type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { subDays } from 'date-fns';
import { CalendarDays } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, View } from 'react-native';

import { spacing, useTheme } from '@/theme';
import { formatShortDate, fromDateString, toDateString } from '@/utils/date';

import { Chip } from '../ui/Chip';

export interface DateFieldProps {
  value: string;
  onChange: (date: string) => void;
}

/** Today / Yesterday chips plus a calendar for anything else (no future dates). */
export function DateField({ value, onChange }: DateFieldProps) {
  const { colors, isDark } = useTheme();
  const [showIosPicker, setShowIosPicker] = useState(false);
  const today = toDateString(new Date());
  const yesterday = toDateString(subDays(new Date(), 1));
  const isCustom = value !== today && value !== yesterday;

  const openPicker = () => {
    const current = fromDateString(value);
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: current,
        mode: 'date',
        maximumDate: new Date(),
        onChange: (event: DateTimePickerEvent, date?: Date) => {
          if (event.type === 'set' && date) onChange(toDateString(date));
        },
      });
    } else {
      setShowIosPicker((s) => !s);
    }
  };

  return (
    <View style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        <Chip label="Today" selected={value === today} onPress={() => onChange(today)} />
        <Chip label="Yesterday" selected={value === yesterday} onPress={() => onChange(yesterday)} />
        <Chip
          label={isCustom ? formatShortDate(value) : 'Pick date'}
          selected={isCustom}
          onPress={openPicker}
          icon={<CalendarDays size={16} color={isCustom ? colors.textPrimary : colors.textSecondary} />}
        />
      </View>
      {Platform.OS === 'ios' && showIosPicker ? (
        <DateTimePicker
          value={fromDateString(value)}
          mode="date"
          display="inline"
          maximumDate={new Date()}
          themeVariant={isDark ? 'dark' : 'light'}
          accentColor={colors.accent}
          onChange={(_event: DateTimePickerEvent, date?: Date) => {
            if (date) onChange(toDateString(date));
          }}
        />
      ) : null}
    </View>
  );
}
