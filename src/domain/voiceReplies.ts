import type { ParsedVoiceIntent } from '@/types/domain';
import { formatMoney } from '@/utils/currency';

/** "$50" for whole amounts, "$18.40" otherwise — reads naturally through text-to-speech. */
export function spokenAmount(amount: number, currency: string): string {
  const whole = Math.abs(amount - Math.round(amount)) < 0.005;
  const text = formatMoney(amount, { currency });
  return whole ? text.replace(/[.,]00(?=\D*$)/, '') : text;
}

/** "Logged $50 debit at Sam's Club under Fuel" / "Logged $4,500 credit from Acme Corp under Salary". */
export function loggedReply(intent: Pick<ParsedVoiceIntent, 'type' | 'amount' | 'merchant' | 'category'>, currency: string): string {
  const who = intent.merchant ? (intent.type === 'debit' ? ` at ${intent.merchant}` : ` from ${intent.merchant}`) : '';
  return `Logged ${spokenAmount(intent.amount, currency)} ${intent.type}${who} under ${intent.category}`;
}

/** Question asked when the parse is uncertain. */
export function confirmReply(intent: Pick<ParsedVoiceIntent, 'type' | 'amount' | 'merchant' | 'category'>, currency: string): string {
  const what = intent.type === 'debit' ? 'an expense' : 'income';
  const who = intent.merchant ? (intent.type === 'debit' ? ` at ${intent.merchant}` : ` from ${intent.merchant}`) : '';
  return `Should I log ${what} of ${spokenAmount(intent.amount, currency)}${who} under ${intent.category}?`;
}

export const NO_AMOUNT_REPLY = 'I didn’t catch the amount. Try something like: fifty dollars at Costco for groceries.';
export const NOT_HEARD_REPLY = 'Sorry, I didn’t hear anything.';
