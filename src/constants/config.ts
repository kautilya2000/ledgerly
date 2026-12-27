import type { PaymentMethod } from '@/types/database';

/** Monthly statement schedule: local notification on the 1st at 09:00. */
export const MONTHLY_REPORT_SCHEDULE = { day: 1, hour: 9, minute: 0 } as const;

/** Wake phrase for in-app hands-free listening (matched case-insensitively). */
export const WAKE_PHRASES = ['hey jarvis', 'hi jarvis', 'ok jarvis', 'okay jarvis'] as const;

/** Below this parser confidence Jarvis asks the user to confirm before saving. */
export const VOICE_AUTO_SAVE_CONFIDENCE = 0.85;

export const PAYMENT_METHODS: readonly { value: PaymentMethod; label: string }[] = [
  { value: 'debit_card', label: 'Debit Card' },
  { value: 'credit_card', label: 'Credit Card' },
  { value: 'cash', label: 'Cash' },
  { value: 'upi', label: 'UPI' },
  { value: 'bank_transfer', label: 'Bank Transfer' },
  { value: 'other', label: 'Other' },
] as const;

export const RECENT_TRANSACTIONS_LIMIT = 20;

/** Google's free favicon service — used for merchant logos. */
export const FAVICON_ENDPOINT = 'https://www.google.com/s2/favicons';
export const FAVICON_SIZE = 128;
/** Second favicon source, for sites Google has no icon for. */
export const FAVICON_FALLBACK_ENDPOINT = 'https://icons.duckduckgo.com/ip3';
/**
 * Company-name search (Clearbit's free autocomplete, no key): finds the website
 * of a brand the app doesn't know, so its logo can be shown. Only debit
 * descriptions that look like a brand name are sent (see domain/brandLookup.ts).
 */
export const BRAND_SEARCH_ENDPOINT = 'https://autocomplete.clearbit.com/v1/companies/suggest';
