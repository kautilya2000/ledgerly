import { getCurrency } from '@/constants/currencies';

const formatterCache = new Map<string, Intl.NumberFormat>();

/**
 * Locale of the signed-in user's country ("en-US", "de-DE"). Every amount is
 * formatted the way *they* read numbers, whatever its currency: a US user sees
 * "€1,234.56", a German user sees "1.234,56 €".
 */
let displayLocale: string | null = null;

export function setDisplayLocale(locale: string | null): void {
  if (locale === displayLocale) return;
  displayLocale = locale;
  formatterCache.clear();
}

function formatter(currency: string, compact: boolean, signDisplay: 'auto' | 'always' | 'never'): Intl.NumberFormat {
  const key = `${currency}|${compact}|${signDisplay}`;
  let f = formatterCache.get(key);
  if (!f) {
    const locale = displayLocale ?? getCurrency(currency).locale;
    f = new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      notation: compact ? 'compact' : 'standard',
      maximumFractionDigits: compact ? 1 : undefined,
      signDisplay,
    });
    formatterCache.set(key, f);
  }
  return f;
}

export interface FormatMoneyOptions {
  currency?: string;
  /** "$12.4K" instead of "$12,400.00" — for chart axes and tight tiles. */
  compact?: boolean;
  /** Prefix "+" for credits and "−" for debits regardless of the number's sign. */
  sign?: 'credit' | 'debit' | 'auto' | 'none';
}

/** Locale-aware currency string. Uses a true minus sign (U+2212) for debits. */
export function formatMoney(amount: number, { currency = 'USD', compact = false, sign = 'auto' }: FormatMoneyOptions = {}): string {
  if (!Number.isFinite(amount)) return formatter(currency, compact, 'auto').format(0);
  if (sign === 'credit' || sign === 'debit') {
    const body = formatter(currency, compact, 'never').format(Math.abs(amount));
    return `${sign === 'credit' ? '+' : '−'}${body}`;
  }
  if (sign === 'none') return formatter(currency, compact, 'never').format(Math.abs(amount));
  return formatter(currency, compact, 'auto').format(amount).replace('-', '−');
}

/** Round to cents without float drift (0.1 + 0.2 → 0.3). */
export function roundMoney(amount: number): number {
  return Math.round((amount + Number.EPSILON) * 100) / 100;
}

/**
 * Parse user / voice input like "$4,500", "4.500,50", "1.2k", "₹ 250" into a number.
 * Returns null when there is no usable positive amount.
 */
export function parseAmount(input: string): number | null {
  const text = input.trim().toLowerCase();
  const match = text.match(/(\d[\d.,\s]*)(\s*[km])?/);
  if (!match) return null;

  let digits = match[1]!.replace(/\s/g, '');
  const lastComma = digits.lastIndexOf(',');
  const lastDot = digits.lastIndexOf('.');

  if (lastComma > -1 && lastDot > -1) {
    // Whichever separator comes last is the decimal separator.
    digits = lastComma > lastDot ? digits.replace(/\./g, '').replace(',', '.') : digits.replace(/,/g, '');
  } else if (lastComma > -1) {
    // "1,234" is grouping; "12,50" is a decimal comma.
    digits = /,\d{1,2}$/.test(digits) ? digits.replace(',', '.') : digits.replace(/,/g, '');
  } else if ((digits.match(/\./g) ?? []).length > 1) {
    digits = digits.replace(/\./g, '');
  }

  let value = Number.parseFloat(digits);
  if (!Number.isFinite(value)) return null;
  const suffix = match[2]?.trim();
  if (suffix === 'k') value *= 1_000;
  if (suffix === 'm') value *= 1_000_000;
  value = roundMoney(value);
  return value > 0 ? value : null;
}

/** Keep only digits and one decimal separator, max 2 decimals ("1,234.567" → "1234.56"). */
export function sanitizeAmountText(input: string): string {
  // "1,234.5" → grouping commas; "12,5" (decimal-comma locales) → decimal.
  let text = input.includes('.') ? input.replace(/,/g, '') : input.replace(/,/g, '.');
  text = text.replace(/[^\d.]/g, '');
  const firstDot = text.indexOf('.');
  if (firstDot !== -1) text = text.slice(0, firstDot + 1) + text.slice(firstDot + 1).replace(/\./g, '');
  const [whole = '', fraction] = text.split('.');
  const trimmedWhole = whole.replace(/^0+(?=\d)/, '').slice(0, 10);
  return fraction === undefined ? trimmedWhole : `${trimmedWhole || '0'}.${fraction.slice(0, 2)}`;
}
