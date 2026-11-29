/**
 * Countries the user can pick on first launch. The country decides the
 * user's currency (and number/date formatting): United States → USD,
 * Germany → EUR, India → INR…
 */
export interface Country {
  /** ISO 3166-1 alpha-2 */
  code: string;
  name: string;
  currency: string;
  /** BCP-47 locale for number formatting ("1,234.56" vs "1.234,56"). */
  locale: string;
}

export const COUNTRIES: readonly Country[] = [
  { code: 'US', name: 'United States', currency: 'USD', locale: 'en-US' },
  { code: 'DE', name: 'Germany', currency: 'EUR', locale: 'de-DE' },
  { code: 'IN', name: 'India', currency: 'INR', locale: 'en-IN' },
  { code: 'GB', name: 'United Kingdom', currency: 'GBP', locale: 'en-GB' },
  { code: 'CA', name: 'Canada', currency: 'CAD', locale: 'en-CA' },
  { code: 'AU', name: 'Australia', currency: 'AUD', locale: 'en-AU' },
  { code: 'NZ', name: 'New Zealand', currency: 'NZD', locale: 'en-NZ' },
  { code: 'IE', name: 'Ireland', currency: 'EUR', locale: 'en-IE' },
  { code: 'FR', name: 'France', currency: 'EUR', locale: 'fr-FR' },
  { code: 'ES', name: 'Spain', currency: 'EUR', locale: 'es-ES' },
  { code: 'IT', name: 'Italy', currency: 'EUR', locale: 'it-IT' },
  { code: 'NL', name: 'Netherlands', currency: 'EUR', locale: 'nl-NL' },
  { code: 'BE', name: 'Belgium', currency: 'EUR', locale: 'nl-BE' },
  { code: 'AT', name: 'Austria', currency: 'EUR', locale: 'de-AT' },
  { code: 'PT', name: 'Portugal', currency: 'EUR', locale: 'pt-PT' },
  { code: 'FI', name: 'Finland', currency: 'EUR', locale: 'fi-FI' },
  { code: 'GR', name: 'Greece', currency: 'EUR', locale: 'el-GR' },
  { code: 'LU', name: 'Luxembourg', currency: 'EUR', locale: 'fr-LU' },
  { code: 'SK', name: 'Slovakia', currency: 'EUR', locale: 'sk-SK' },
  { code: 'SI', name: 'Slovenia', currency: 'EUR', locale: 'sl-SI' },
  { code: 'EE', name: 'Estonia', currency: 'EUR', locale: 'et-EE' },
  { code: 'LV', name: 'Latvia', currency: 'EUR', locale: 'lv-LV' },
  { code: 'LT', name: 'Lithuania', currency: 'EUR', locale: 'lt-LT' },
  { code: 'HR', name: 'Croatia', currency: 'EUR', locale: 'hr-HR' },
  { code: 'CY', name: 'Cyprus', currency: 'EUR', locale: 'el-CY' },
  { code: 'MT', name: 'Malta', currency: 'EUR', locale: 'en-MT' },
  { code: 'CH', name: 'Switzerland', currency: 'CHF', locale: 'de-CH' },
  { code: 'SE', name: 'Sweden', currency: 'SEK', locale: 'sv-SE' },
  { code: 'NO', name: 'Norway', currency: 'NOK', locale: 'nb-NO' },
  { code: 'DK', name: 'Denmark', currency: 'DKK', locale: 'da-DK' },
  { code: 'PL', name: 'Poland', currency: 'PLN', locale: 'pl-PL' },
  { code: 'CZ', name: 'Czechia', currency: 'CZK', locale: 'cs-CZ' },
  { code: 'JP', name: 'Japan', currency: 'JPY', locale: 'ja-JP' },
  { code: 'CN', name: 'China', currency: 'CNY', locale: 'zh-CN' },
  { code: 'KR', name: 'South Korea', currency: 'KRW', locale: 'ko-KR' },
  { code: 'SG', name: 'Singapore', currency: 'SGD', locale: 'en-SG' },
  { code: 'HK', name: 'Hong Kong', currency: 'HKD', locale: 'en-HK' },
  { code: 'AE', name: 'United Arab Emirates', currency: 'AED', locale: 'en-AE' },
  { code: 'SA', name: 'Saudi Arabia', currency: 'SAR', locale: 'en-SA' },
  { code: 'MX', name: 'Mexico', currency: 'MXN', locale: 'es-MX' },
  { code: 'BR', name: 'Brazil', currency: 'BRL', locale: 'pt-BR' },
  { code: 'ZA', name: 'South Africa', currency: 'ZAR', locale: 'en-ZA' },
  { code: 'TR', name: 'Türkiye', currency: 'TRY', locale: 'tr-TR' },
  { code: 'IL', name: 'Israel', currency: 'ILS', locale: 'he-IL' },
  { code: 'PH', name: 'Philippines', currency: 'PHP', locale: 'en-PH' },
  { code: 'MY', name: 'Malaysia', currency: 'MYR', locale: 'ms-MY' },
  { code: 'TH', name: 'Thailand', currency: 'THB', locale: 'th-TH' },
  { code: 'ID', name: 'Indonesia', currency: 'IDR', locale: 'id-ID' },
] as const;

const byCode = new Map(COUNTRIES.map((c) => [c.code, c]));

export function getCountry(code: string | null | undefined): Country | undefined {
  return code ? byCode.get(code.toUpperCase()) : undefined;
}

/** Regional-indicator flag emoji: "DE" → 🇩🇪 */
export function flagEmoji(code: string): string {
  return code
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
    .replace(/./g, (ch) => String.fromCodePoint(0x1f1e6 + ch.charCodeAt(0) - 65));
}

/** Best guess from a device locale like "en-US", "de-DE", "de" (→ null when unknown). */
export function countryFromLocale(locale: string | null | undefined): Country | null {
  const region = locale?.split(/[-_]/).find((part, i) => i > 0 && /^[A-Za-z]{2}$/.test(part));
  return getCountry(region) ?? null;
}

/** Sorted for pickers, with the suggested country first. */
export function countriesForPicker(suggested?: string | null): Country[] {
  const sorted = [...COUNTRIES].sort((a, b) => a.name.localeCompare(b.name));
  const first = suggested ? sorted.find((c) => c.code === suggested) : undefined;
  return first ? [first, ...sorted.filter((c) => c !== first)] : sorted;
}
