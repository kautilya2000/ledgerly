import AsyncStorage from '@react-native-async-storage/async-storage';

import { ECB_CURRENCIES, parseCurrencyApi, parseFrankfurter } from '@/domain/currency';

import { AppError } from './errors';

/**
 * Daily exchange rates from free, key-less sources:
 *  1. Frankfurter — official European Central Bank reference rates.
 *  2. fawazahmed0/currency-api on jsDelivr — covers currencies the ECB doesn't (AED, SAR…).
 *  3. The last rate this device saw for the pair (offline).
 * Rates for past dates never change, so they're cached forever.
 */

const TIMEOUT_MS = 8000;
const CACHE_PREFIX = 'ledgerly.fx.';

export interface FxRate {
  rate: number;
  /** Date the rate is published for (weekends/holidays use the previous business day). */
  rateDate: string;
  source: 'ecb' | 'currency-api' | 'cache';
}

async function fetchJson(url: string): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: controller.signal, headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Rate to convert 1 unit of `from` into `to` on `date` (YYYY-MM-DD). */
export async function getRate(from: string, to: string, date: string): Promise<FxRate> {
  if (from === to) return { rate: 1, rateDate: date, source: 'ecb' };
  const isToday = date >= todayIso();
  const key = `${CACHE_PREFIX}${from}-${to}-${date}`;
  const latestKey = `${CACHE_PREFIX}${from}-${to}-latest`;

  if (!isToday) {
    const cached = await AsyncStorage.getItem(key).catch(() => null);
    if (cached) return { ...(JSON.parse(cached) as Omit<FxRate, 'source'>), source: 'cache' };
  }

  const remember = async (fx: Omit<FxRate, 'source'>) => {
    const value = JSON.stringify(fx);
    await AsyncStorage.multiSet([
      ...(isToday ? [] : ([[key, value]] as [string, string][])),
      [latestKey, value],
    ]).catch(() => undefined);
  };

  if (ECB_CURRENCIES.has(from) && ECB_CURRENCIES.has(to)) {
    try {
      const path = isToday ? 'latest' : date;
      const parsed = parseFrankfurter(await fetchJson(`https://api.frankfurter.dev/v1/${path}?from=${from}&to=${to}`), to);
      if (parsed) {
        const fx = { rate: parsed.rate, rateDate: parsed.date };
        await remember(fx);
        return { ...fx, source: 'ecb' };
      }
    } catch {
      // try the next source
    }
  }

  try {
    const version = isToday ? 'latest' : date;
    const url = `https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@${version}/v1/currencies/${from.toLowerCase()}.json`;
    const parsed = parseCurrencyApi(await fetchJson(url), from, to);
    if (parsed) {
      const fx = { rate: parsed.rate, rateDate: parsed.date };
      await remember(fx);
      return { ...fx, source: 'currency-api' };
    }
  } catch {
    // fall back to the last known rate
  }

  const last = await AsyncStorage.getItem(latestKey).catch(() => null);
  if (last) return { ...(JSON.parse(last) as Omit<FxRate, 'source'>), source: 'cache' };

  throw new AppError(
    'fx_unavailable',
    `Couldn’t get the ${from}→${to} exchange rate. Connect to the internet to share this entry with the household, or save it as personal.`,
  );
}
