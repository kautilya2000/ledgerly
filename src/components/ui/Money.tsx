import type { TransactionType } from '@/types/database';
import { formatMoney } from '@/utils/currency';

import { Text, type TextProps } from './Text';

export interface MoneyProps extends Omit<TextProps, 'children' | 'variant'> {
  amount: number;
  currency?: string;
  /** Colors and signs the figure: credit → green "+", debit → rose "−". */
  type?: TransactionType;
  size?: 'display' | 'title' | 'body' | 'caption';
  compact?: boolean;
}

const VARIANT = {
  display: 'displayMoney',
  title: 'titleMoney',
  body: 'bodyMoney',
  caption: 'captionMoney',
} as const;

/** Currency figure with tabular numerals and credit/debit color coding. */
export function Money({ amount, currency, type, size = 'body', compact, color, ...rest }: MoneyProps) {
  const text = formatMoney(amount, { currency, compact, sign: type ?? 'auto' });
  const resolvedColor = color ?? (type === 'credit' ? 'credit' : type === 'debit' ? 'debit' : 'textPrimary');
  return (
    <Text
      {...rest}
      variant={VARIANT[size]}
      color={resolvedColor}
      accessibilityLabel={`${type === 'credit' ? 'Credit' : type === 'debit' ? 'Debit' : ''} ${text}`.trim()}
    >
      {text}
    </Text>
  );
}
