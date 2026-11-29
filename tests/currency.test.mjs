import { test } from 'node:test';
import assert from 'node:assert/strict';

const R = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const { getCountry, countryFromLocale, flagEmoji, countriesForPicker, COUNTRIES } = await import(`${R}/src/constants/countries.ts`);
const { CURRENCIES } = await import(`${R}/src/constants/currencies.ts`);
const { amountForScope, convertAmount, needsConversionHint, parseFrankfurter, parseCurrencyApi } = await import(`${R}/src/domain/currency.ts`);
const { formatMoney, setDisplayLocale } = await import(`${R}/src/utils/currency.ts`);

test('country decides the currency', () => {
  assert.equal(getCountry('US').currency, 'USD');
  assert.equal(getCountry('de').currency, 'EUR');
  assert.equal(getCountry('IN').currency, 'INR');
  assert.equal(getCountry('XX'), undefined);
  // Every country's currency is formattable/selectable.
  const codes = new Set(CURRENCIES.map((c) => c.code));
  for (const c of COUNTRIES) assert.ok(codes.has(c.currency), `${c.name} → ${c.currency} missing from CURRENCIES`);
});

test('device locale suggests a country', () => {
  assert.equal(countryFromLocale('en-US').code, 'US');
  assert.equal(countryFromLocale('de-DE').code, 'DE');
  assert.equal(countryFromLocale('de_AT').code, 'AT');
  assert.equal(countryFromLocale('zh-Hans-CN').code, 'CN');
  assert.equal(countryFromLocale('de'), null);
  assert.equal(flagEmoji('DE'), '🇩🇪');
  assert.equal(countriesForPicker('DE')[0].code, 'DE');
});

test('family totals use the household amount; personal totals the original', () => {
  const eurEntry = { amount: 50, currency: 'EUR', household_amount: 54.95, household_id: 'h1' };
  assert.equal(amountForScope(eurEntry, 'household'), 54.95);
  assert.equal(amountForScope(eurEntry, 'personal'), 50);
  assert.equal(amountForScope({ ...eurEntry, household_id: null, household_amount: null }, 'household'), 50);
  assert.equal(needsConversionHint(eurEntry, 'USD'), true);
  assert.equal(needsConversionHint({ ...eurEntry, currency: 'USD' }, 'USD'), false);
  assert.equal(convertAmount(50, 1.099), 54.95);
  assert.equal(convertAmount(0.1 + 0.2, 1), 0.3);
});

test('exchange-rate responses are parsed defensively', () => {
  assert.deepEqual(parseFrankfurter({ amount: 1, base: 'EUR', date: '2026-11-20', rates: { USD: 1.099 } }, 'USD'), { rate: 1.099, date: '2026-11-20' });
  assert.equal(parseFrankfurter({ rates: {} }, 'USD'), null);
  assert.equal(parseFrankfurter(null, 'USD'), null);
  assert.deepEqual(parseCurrencyApi({ date: '2026-11-28', usd: { aed: 3.6725 } }, 'USD', 'AED'), { rate: 3.6725, date: '2026-11-28' });
  assert.equal(parseCurrencyApi({ date: '2026-11-28', usd: { aed: -1 } }, 'USD', 'AED'), null);
});

test('money is formatted the way the user reads numbers', () => {
  setDisplayLocale('en-US');
  assert.equal(formatMoney(1234.5, { currency: 'EUR' }), '€1,234.50');
  assert.equal(formatMoney(1234.5, { currency: 'USD' }), '$1,234.50');
  setDisplayLocale('de-DE');
  assert.match(formatMoney(1234.5, { currency: 'EUR' }), /^1\.234,50\s€$/);
  assert.match(formatMoney(-12, { currency: 'USD' }), /^−12,00\s\$$/);
  setDisplayLocale(null);
  assert.equal(formatMoney(50, { currency: 'USD', sign: 'debit' }), '−$50.00');
});
