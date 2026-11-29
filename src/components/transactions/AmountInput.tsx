import { useRef } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { getCurrency } from '@/constants/currencies';
import { typography, useTheme } from '@/theme';
import type { TransactionType } from '@/types/database';
import { sanitizeAmountText } from '@/utils/currency';

import { Text } from '../ui/Text';
import type { TextInputHandle } from '../ui/TextField';

export interface AmountInputProps {
  value: string;
  onChange: (text: string) => void;
  currency: string;
  type: TransactionType;
  autoFocus?: boolean;
  error?: string | null;
}

/** Big centered amount with currency symbol, colored by credit/debit. */
export function AmountInput({ value, onChange, currency, type, autoFocus, error }: AmountInputProps) {
  const { colors } = useTheme();
  const ref = useRef<TextInputHandle>(null);
  const { symbol } = getCurrency(currency);
  const tint = type === 'credit' ? colors.credit : colors.debit;

  return (
    <Pressable onPress={() => ref.current?.focus()} accessibilityRole="none" style={{ alignItems: 'center', gap: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
        <Text style={[typography.displayMoney, { color: value ? tint : colors.textTertiary, fontSize: 40 }]}>
          {type === 'credit' ? '+' : '−'}
          {symbol}
        </Text>
        <TextInput
          ref={ref}
          value={value}
          onChangeText={(t) => onChange(sanitizeAmountText(t))}
          placeholder="0"
          placeholderTextColor={colors.textTertiary}
          keyboardType="decimal-pad"
          autoFocus={autoFocus}
          selectionColor={tint}
          accessibilityLabel={`Amount in ${currency}`}
          style={[typography.displayMoney, { color: tint, minWidth: 40, padding: 0, fontSize: 52, lineHeight: 60 }]}
        />
      </View>
      {error ? (
        <Text variant="caption" color="danger">
          {error}
        </Text>
      ) : null}
    </Pressable>
  );
}
