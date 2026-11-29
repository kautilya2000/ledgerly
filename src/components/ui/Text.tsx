import { Text as RNText, type TextProps as RNTextProps } from 'react-native';

import { typography, useTheme, type ThemeColors, type TypographyVariant } from '@/theme';

type TextColor = Extract<
  keyof ThemeColors,
  'textPrimary' | 'textSecondary' | 'textTertiary' | 'textInverse' | 'textOnAccent' | 'accent' | 'credit' | 'debit' | 'warning' | 'danger' | 'success'
>;

export interface TextProps extends RNTextProps {
  variant?: TypographyVariant;
  color?: TextColor;
  align?: 'left' | 'center' | 'right';
}

export function Text({ variant = 'body', color = 'textPrimary', align, style, ...rest }: TextProps) {
  const { colors } = useTheme();
  return (
    <RNText
      {...rest}
      style={[typography[variant], { color: colors[color] }, align ? { textAlign: align } : null, style]}
    />
  );
}
