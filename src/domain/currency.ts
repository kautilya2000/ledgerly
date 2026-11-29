/**
 * Multi-currency rules (pure, unit-tested).
 *
 * Every entry is recorded in its author's own currency (from their country).
 * When an entry is shared with a household whose currency differs, it also
 * stores the exchange rate for its date and the converted `household_amount`,
 * so family totals, analytics and statements always add like with like.
 */

/** Minimal shape needed to value a transaction in a scope's currency. */
export interface ConvertibleEntry {
  amount: number;
  currency: string;
  household_amount: number | null;
  household_id: string | null;
}

export function roundTo2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function convertAmount(amount: number, rate: number): number {
  return roundTo2(amount * rate);
}

/**
 * The amount to use when summing a list for a scope.
 * Family view: the household-currency amount; personal view: the entry's own amount.
 */
export function amountForScope(entry: ConvertibleEntry, scope: 'personal' | 'household'): number {
  if (scope === 'household' && entry.household_id && entry.household_amount !== null) return Number(entry.household_amount);
  return Number(entry.amount);
}

/** True when a row in this scope shows a different currency than the scope's totals. */
export function needsConversionHint(entry: ConvertibleEntry, scopeCurrency: string): boolean {
  return entry.currency !== scopeCurrency && entry.household_amount !== null;
}

/** Frankfurter (ECB): { amount, base, date, rates: { EUR: 0.91 } } */
export function parseFrankfurter(json: unknown, to: string): { rate: number; date: string } | null {
  const data = json as { rates?: Record<string, unknown>; date?: unknown } | null;
  const rate = Number(data?.rates?.[to]);
  return Number.isFinite(rate) && rate > 0 && typeof data?.date === 'string' ? { rate, date: data.date } : null;
}

/** fawazahmed0/currency-api: { date, usd: { eur: 0.91 } } */
export function parseCurrencyApi(json: unknown, from: string, to: string): { rate: number; date: string } | null {
  const data = json as Record<string, unknown> | null;
  const table = data?.[from.toLowerCase()] as Record<string, unknown> | undefined;
  const rate = Number(table?.[to.toLowerCase()]);
  return Number.isFinite(rate) && rate > 0 && typeof data?.date === 'string' ? { rate, date: data.date } : null;
}

/** Currencies the ECB (Frankfurter) publishes; anything else goes to the fallback source. */
export const ECB_CURRENCIES = new Set([
  'AUD', 'BGN', 'BRL', 'CAD', 'CHF', 'CNY', 'CZK', 'DKK', 'EUR', 'GBP', 'HKD', 'HUF', 'IDR', 'ILS', 'INR', 'ISK',
  'JPY', 'KRW', 'MXN', 'MYR', 'NOK', 'NZD', 'PHP', 'PLN', 'RON', 'SEK', 'SGD', 'THB', 'TRY', 'USD', 'ZAR',
]);
