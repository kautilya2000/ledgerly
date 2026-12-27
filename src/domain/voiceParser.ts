import { getSystemCategory, DEFAULT_CATEGORY_SLUG } from '@/constants/categories';
import type { PaymentMethod, TransactionType } from '@/types/database';
import type { ParsedVoiceIntent } from '@/types/domain';

import { categorySlugFromLabel, inferCategorySlug } from './categoryEngine';
import { findKnownMerchant, resolveMerchant } from './merchants';
import { replaceNumberWords } from './numberWords';
import { titleCase } from './text';

/**
 * Offline, deterministic parser for voice commands — the fallback when the
 * free LLM endpoint is unreachable, and the safety net that fills fields the
 * LLM leaves out. Handles phrasings like:
 *   "Hey Jarvis, add an expense of $50 from Sam's Club for fuel"
 *   "log salary credited of $4,500 from Acme Corp"
 *   "spent twenty bucks on lunch at Chipotle yesterday with cash"
 */

export type VoiceParseOutcome =
  | { ok: true; intent: ParsedVoiceIntent }
  | { ok: false; reason: 'empty' | 'no-amount'; partial: Partial<ParsedVoiceIntent> };

// "Jarvis" as Telugu speech recognizers spell it (జార్విస్ / జార్వీస్), with హే/హాయ్ for "hey"/"hi".
const TE_JARVIS = '(?:జార్విస్|జార్వీస్|జార్విజ్)';
const TE_HEY = '(?:హే|హాయ్|ఓకే)';
// …and as Hindi recognizers spell it (जार्विस / जारविस), with हे/हाय/ओके.
const HI_JARVIS = '(?:जार्विस|जारविस|जार्वीस)';
const HI_HEY = '(?:हे|हाय|ओके)';

const WAKE_RE = new RegExp(
  `^\\s*(?:(?:(?:hey|hi|ok(?:ay)?|yo)[\\s,]+)?jarvis\\b|(?:${TE_HEY}[\\s,]*)?${TE_JARVIS}|(?:${HI_HEY}[\\s,]*)?${HI_JARVIS})[\\s,.!:-]*`,
  'i',
);

/** Remove a leading "Hey Jarvis," from the utterance. */
export function stripWakePhrase(text: string): string {
  return text.replace(WAKE_RE, '').trim();
}

/** Index just after the wake phrase if the text contains one anywhere, else -1. */
export function findWakePhrase(text: string): number {
  const m =
    /\b(?:hey|hi|ok(?:ay)?)[\s,]+jarvis\b[\s,.!:-]*/i.exec(text) ??
    new RegExp(`${TE_HEY}[\\s,]*${TE_JARVIS}[\\s,.!:-]*`).exec(text) ??
    new RegExp(`${HI_HEY}[\\s,]*${HI_JARVIS}[\\s,.!:-]*`).exec(text);
  return m ? m.index + m[0].length : -1;
}

const CREDIT_CUES = [
  'salary', 'paycheck', 'payroll', 'wages', 'credited', 'credit', 'income', 'received', 'receive', 'got paid',
  'paid me', 'deposit', 'deposited', 'refund', 'refunded', 'bonus', 'earned', 'dividend', 'dividends', 'interest earned',
  'reimbursed', 'reimbursement', 'cashback', 'cash back', 'stipend',
];
const DEBIT_CUES = [
  'expense', 'expenses', 'spent', 'spend', 'paid', 'pay for', 'bought', 'buy', 'purchase', 'purchased', 'debit',
  'debited', 'charged', 'cost', 'costs', 'bill',
];

function countCues(text: string, cues: readonly string[]): number {
  return cues.reduce((n, cue) => n + (new RegExp(`\\b${cue.replace(/ /g, '\\s+')}\\b`).test(text) ? 1 : 0), 0);
}

function detectType(text: string): { type: TransactionType; explicit: boolean } {
  const credit = countCues(text, CREDIT_CUES);
  // "got paid" / "paid me" are income; don't let them count as the debit cue "paid".
  const debit = countCues(text.replace(/\b(?:got|get|was|were|been)\s+paid\b|\bpaid\s+me\b/g, ' '), DEBIT_CUES);
  if (/\b(?:add|log|record)\s+(?:an?\s+)?(?:expense|debit)\b/.test(text)) return { type: 'debit', explicit: true };
  if (/\b(?:add|log|record)\s+(?:an?\s+|my\s+)?(?:income|salary|credit|paycheck)\b/.test(text)) return { type: 'credit', explicit: true };
  if (credit > debit) return { type: 'credit', explicit: true };
  return { type: 'debit', explicit: debit > 0 };
}

// --- Amount -------------------------------------------------------------------

const CURRENCY_WORDS = '(?:dollars?|bucks|usd|rupees?|rs\\.?|inr|euros?|eur|pounds?|gbp|quid)';
const MONEY_RE = new RegExp(
  [
    // $50, $ 4,500.25, ₹500, €12, £3.50, rs 500, rs. 500, inr 500
    `(?:[$₹€£]|\\brs\\.?|\\binr|\\busd)\\s?(\\d[\\d,]*(?:\\.\\d{1,2})?)(\\s?k\\b)?`,
    // 50 dollars, 4.5k, 500 rupees
    `\\b(\\d[\\d,]*(?:\\.\\d{1,2})?)(\\s?k\\b)?\\s*${CURRENCY_WORDS}\\b`,
  ].join('|'),
  'i',
);
const BARE_NUMBER_RE = /\b(\d[\d,]*(?:\.\d{1,2})?)(\s?k\b)?(?!\s*(?:st|nd|rd|th|days?|weeks?|months?|years?|am|pm|o'?clock|%|percent)\b)/i;

function toAmount(digits: string, k: string | undefined): number | null {
  const value = Number(digits.replace(/,/g, '')) * (k ? 1000 : 1);
  return Number.isFinite(value) && value > 0 ? Math.round(value * 100) / 100 : null;
}

function extractAmount(text: string): { amount: number | null; marked: boolean; span: [number, number] | null } {
  const money = MONEY_RE.exec(text);
  if (money) {
    const digits = money[1] ?? money[3];
    const k = money[2] ?? money[4];
    const amount = digits ? toAmount(digits, k) : null;
    if (amount) return { amount, marked: true, span: [money.index, money.index + money[0].length] };
  }
  // Skip day numbers in dates ("on november 3", "the 3rd").
  const withoutDates = text.replace(DATE_PHRASE_RE, (m) => ' '.repeat(m.length));
  const bare = BARE_NUMBER_RE.exec(withoutDates);
  if (bare?.[1]) {
    const amount = toAmount(bare[1], bare[2]);
    if (amount) return { amount, marked: false, span: [bare.index, bare.index + bare[0].length] };
  }
  return { amount: null, marked: false, span: null };
}

// --- Date ---------------------------------------------------------------------

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const MONTH_RE = `(${MONTHS.join('|')}|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec)`;
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const DATE_PHRASE_RE = new RegExp(
  `\\b(?:on\\s+)?(?:${MONTH_RE}\\s+(\\d{1,2})(?:st|nd|rd|th)?|(?:the\\s+)?(\\d{1,2})(?:st|nd|rd|th)(?:\\s+of\\s+${MONTH_RE})?|(\\d{1,2})\\s+${MONTH_RE})\\b`,
  'gi',
);

function iso(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

function monthIndex(name: string): number {
  const n = name.toLowerCase();
  return MONTHS.findIndex((m) => m.startsWith(n.slice(0, 3)));
}

/** Resolve relative/explicit dates against `today`; never returns a future date. */
export function extractDate(text: string, today: Date): { date: string; explicit: boolean } {
  const base = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const shift = (days: number) => {
    const d = new Date(base);
    d.setDate(d.getDate() - days);
    return d;
  };

  if (/\bday before yesterday\b/.test(text)) return { date: iso(shift(2)), explicit: true };
  if (/\byesterday\b/.test(text)) return { date: iso(shift(1)), explicit: true };
  const ago = /\b(\d{1,2})\s+days?\s+ago\b/.exec(text);
  if (ago) return { date: iso(shift(Number(ago[1]))), explicit: true };
  if (/\b(?:a|one)\s+week\s+ago\b|\blast\s+week\b/.test(text)) return { date: iso(shift(7)), explicit: true };

  const weekday = new RegExp(`\\b(?:last|on|this(?:\\s+past)?)\\s+(${WEEKDAYS.join('|')})\\b`).exec(text);
  if (weekday) {
    const target = WEEKDAYS.indexOf(weekday[1]!);
    let diff = (base.getDay() - target + 7) % 7;
    if (diff === 0) diff = /\blast\b/.test(weekday[0]) ? 7 : 0;
    return { date: iso(shift(diff)), explicit: true };
  }

  DATE_PHRASE_RE.lastIndex = 0;
  const m = DATE_PHRASE_RE.exec(text);
  DATE_PHRASE_RE.lastIndex = 0;
  if (m) {
    const monthName = m[1] ?? m[4] ?? m[6];
    const day = Number(m[2] ?? m[3] ?? m[5]);
    if (day >= 1 && day <= 31) {
      let month = monthName ? monthIndex(monthName) : base.getMonth();
      let year = base.getFullYear();
      let candidate = new Date(year, month, day);
      // "the 30th" said on the 2nd means last month; "December 28" said in January means last year.
      if (candidate > base) {
        if (monthName) year -= 1;
        else month -= 1;
        candidate = new Date(year, month, day);
      }
      return { date: iso(candidate), explicit: true };
    }
  }
  return { date: iso(base), explicit: false };
}

// --- Counterparty, category, payment ------------------------------------------

const STOP_WORDS =
  '(?:for|on|under|in\\s+category|category|as|yesterday|today|tonight|this\\s+morning|last|ago|via|using|with|by|paid|and|which|that|to\\s+my|into|worth|of\\s+\\$|' +
  MONTHS.join('|') +
  ')';
const COUNTERPARTY_RE = new RegExp(`\\b(?:at|from|to|in|with)\\s+(?!category\\b|the\\s+(?:${MONTHS.join('|')}))(.+?)(?=\\s+${STOP_WORDS}\\b|[.,!?]|$)`, 'gi');
const CATEGORY_RE = /\b(?:for|on|under|in\s+category|category(?:\s+is)?|as)\s+(?:the\s+|my\s+|some\s+)?([a-z][a-z &'-]*?)(?=\s+(?:at|from|to|with|via|using|by|on|yesterday|today|last|and|ago)\b|[.,!?]|$)/i;

const PAYMENT_PATTERNS: [RegExp, PaymentMethod][] = [
  [/\b(?:in|with|by|using|paid)\s+cash\b|\bcash\b/, 'cash'],
  [/\bcredit\s+card\b/, 'credit_card'],
  [/\bdebit\s+card\b|\b(?:with|by|using|on)\s+(?:my\s+)?card\b/, 'debit_card'],
  [/\b(?:upi|gpay|google\s+pay|phonepe|paytm)\b/, 'upi'],
  [/\b(?:bank\s+transfer|wire|zelle|ach|neft|imps)\b/, 'bank_transfer'],
];

/** Words that name a category, not a merchant ("add 50 to groceries"). */
const CATEGORY_WORDS = new Set([
  'fuel', 'gas', 'petrol', 'diesel', 'groceries', 'grocery', 'food', 'lunch', 'dinner', 'breakfast', 'coffee', 'dining',
  'rent', 'medicine', 'medication', 'medicines', 'pharmacy', 'bills', 'utilities', 'shopping', 'travel', 'transport',
  'entertainment', 'education', 'salary', 'income', 'savings', 'expenses', 'expense', 'tips',
]);

/**
 * Labels that name a category rather than what was bought ("for fuel", "on groceries").
 * Anything else after "for" ("for coffee", "for Nissan") is kept as the description.
 */
const CATEGORY_NAMES = new Set([
  'fuel', 'gas', 'petrol', 'diesel', 'groceries', 'grocery', 'food', 'dining', 'rent', 'medicine', 'medication',
  'medicines', 'pharmacy', 'bills', 'bill', 'utilities', 'utility', 'shopping', 'travel', 'transport', 'transportation',
  'entertainment', 'education', 'salary', 'income', 'savings', 'expenses', 'expense', 'tips', 'other', 'misc',
  'miscellaneous', 'other expense', 'other expenses', 'stuff', 'things', 'personal', 'household', 'family',
]);

const NOT_A_COUNTERPARTY = new RegExp(
  `^(?:cash|card|my\\s+card|credit\\s+card|debit\\s+card|upi|the\\s+bank|bank|${WEEKDAYS.join('|')}|${MONTHS.join('|')}|my\\s+account|account|total)$`,
);

function extractCounterparty(text: string, original: string, type: TransactionType): string | null {
  COUNTERPARTY_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  const candidates: string[] = [];
  while ((m = COUNTERPARTY_RE.exec(text))) {
    const raw = m[1]!.trim().replace(/^(?:the|my)\s+/, '');
    if (!raw || NOT_A_COUNTERPARTY.test(raw) || CATEGORY_WORDS.has(raw) || /^\$?\d/.test(raw)) continue;
    // Recover the user's own capitalisation from the original transcript.
    const at = original.toLowerCase().indexOf(raw);
    candidates.push(at >= 0 ? original.slice(at, at + raw.length) : raw);
  }
  COUNTERPARTY_RE.lastIndex = 0;

  // Credits come "from" someone; debits are "at"/"from"/"to" a merchant — first good match wins.
  const chosen = candidates[0] ?? null;
  if (chosen) return titleCase(chosen).replace(/\s+/g, ' ');
  if (type === 'debit') return findKnownMerchant(text)?.name ?? null;
  return null;
}

const DATE_OR_FILLER = /^(?:today|yesterday|it|that|this|me|myself|the|a|an|my|some|lunch money)$/;

function extractCategoryLabel(text: string): string | null {
  const m = CATEGORY_RE.exec(text);
  const label = m?.[1]?.trim().replace(/\s+(?:expense|expenses|stuff|things)$/, '');
  if (!label || DATE_OR_FILLER.test(label) || WEEKDAYS.includes(label)) return null;
  return label;
}

/** Everything in a command that isn't who or what: verbs, currency, dates, payment, joining words. */
const COMMAND_WORDS = new RegExp(
  `\\b(?:please|can|could|you|i|i've|i'm|just|have|had|add(?:ed)?|log(?:ged)?|record(?:ed)?|enter|save|note|put|new|an?|the|my|some|` +
    `me|of|for|on|at|to|from|in|with|via|by|using|under|as|and|is|was|it|this|that|spen[dt]|paid|pay|bought|buy|got|get|` +
    `purchased?|charged?|costs?|debit(?:ed)?|expenses?|transaction|entry|amount|category|worth|total|` +
    `cash|credit\\s+card|debit\\s+card|card|upi|gpay|google\\s+pay|phonepe|paytm|bank\\s+transfer|wire|zelle|ach|neft|imps|` +
    `day\\s+before\\s+yesterday|yesterday|today|tonight|now|(?:this\\s+)?(?:morning|afternoon|evening)|` +
    `(?:\\d+\\s+days?|(?:a|one)\\s+week)\\s+ago|last\\s+(?:week|night)|(?:(?:last|this)\\s+)?(?:${WEEKDAYS.join('|')})|` +
    `${CURRENCY_WORDS}|cents?)(?![a-z0-9'])`,
  'g',
);

/**
 * A name said on its own, with no "at" or "for": "Shorty's $12.60", "add 15
 * coffee mug". It's what's left once the rest of the command is taken out, and
 * only when that is a short name rather than the remains of a sentence.
 */
function extractBareDescription(text: string, amountSpan: [number, number] | null, label: string | null): string | null {
  let rest = amountSpan ? `${text.slice(0, amountSpan[0])} , ${text.slice(amountSpan[1])}` : text;
  if (label) rest = rest.replace(CATEGORY_RE, ' , ');
  const parts = rest
    .replace(DATE_PHRASE_RE, ' , ')
    .replace(COMMAND_WORDS, ' , ')
    .split(/[,.!?;:]+(?=\s|$)/)
    .map((part) => part.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  // One run of words is a name; several are pieces of a sentence.
  const name = parts.length === 1 ? parts[0]! : null;
  if (!name || !/^[a-z][a-z0-9 &'.-]*$/.test(name) || / \d/.test(name)) return null;
  if (name.length < 3 || name.split(' ').length > 3) return null;
  return CATEGORY_NAMES.has(name) ? null : name;
}

function extractPayment(text: string): PaymentMethod | null {
  return PAYMENT_PATTERNS.find(([re]) => re.test(text))?.[1] ?? null;
}

// --- Entry point --------------------------------------------------------------

export function parseVoiceCommand(transcript: string, today: Date = new Date()): VoiceParseOutcome {
  const original = stripWakePhrase(transcript).replace(/\s+/g, ' ').trim();
  if (!original) return { ok: false, reason: 'empty', partial: {} };

  const text = replaceNumberWords(original.toLowerCase().replace(/[‘’]/g, "'"));
  const { type, explicit: typeExplicit } = detectType(text);
  const { amount, marked, span } = extractAmount(text);
  const { date, explicit: dateExplicit } = extractDate(text, today);
  const counterparty = extractCounterparty(text, replaceNumberWords(original), type);
  const label = extractCategoryLabel(text);

  // Category: spoken label first ("for fuel"), then keywords anywhere, then the merchant's usual one.
  let slug = label ? categorySlugFromLabel(type, label) : DEFAULT_CATEGORY_SLUG[type];
  const fromLabel = Boolean(label) && slug !== DEFAULT_CATEGORY_SLUG[type];
  if (!fromLabel) slug = inferCategorySlug(type, text) ?? resolveMerchant(counterparty)?.category ?? DEFAULT_CATEGORY_SLUG[type];

  // What was bought, when it isn't a category name: "$12 for coffee mug", "200 for Nissan".
  const labelled = label?.replace(/^(?:a|an)\s+/, '') ?? null;
  const named = labelled && !CATEGORY_NAMES.has(labelled) ? labelled : null;
  const item = named ?? (counterparty ? null : extractBareDescription(text, span, label));
  const description = type === 'debit' && item ? titleCase(item).replace(/\s+/g, ' ') : null;
  const said = counterparty ?? description;
  if (!fromLabel && !counterparty && description) {
    slug = resolveMerchant(description)?.category ?? slug;
  }
  const category = getSystemCategory(slug)?.name ?? (type === 'debit' ? 'Other Expense' : 'Other Income');

  const merchant = type === 'debit' ? (resolveMerchant(said)?.name ?? said) : counterparty;
  // Both a place and an item ("at Walmart for a coffee mug"): keep the item as a note.
  const notes = counterparty && description && resolveMerchant(description)?.name !== merchant ? description : null;

  let confidence = 0.35;
  if (amount) confidence += marked ? 0.3 : 0.2;
  if (typeExplicit) confidence += 0.12;
  if (merchant) confidence += 0.1;
  if (fromLabel || slug !== DEFAULT_CATEGORY_SLUG[type]) confidence += 0.08;
  if (dateExplicit) confidence += 0.02;
  confidence = Math.min(0.95, Math.round(confidence * 100) / 100);

  const intent: ParsedVoiceIntent = {
    type,
    amount: amount ?? 0,
    merchant,
    category,
    date,
    confidence,
    paymentMethod: type === 'debit' ? extractPayment(text) : null,
    notes,
  };

  if (!amount) return { ok: false, reason: 'no-amount', partial: { ...intent, amount: undefined } };
  return { ok: true, intent };
}
