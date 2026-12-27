import { withoutItemWords } from './itemIcons';
import { normalizeText } from './text';

/**
 * Pure rules for looking up a logo for any brand name the user says or types
 * (the network part is in services/brandLogos.ts). The aim: "Ameren Power Bill",
 * "Gqt Movie" or "First Watch" find their brand, while "Coffee", "Room Rent"
 * or "Nov 22 - Dec 5" are left alone and keep their category icon.
 */

/** Words that describe what was paid for, not who: dropped from the end of a name before searching. */
const TRAILING_WORDS = new Set([
  'bill',
  'bills',
  'payment',
  'payments',
  'emi',
  'installment',
  'movie',
  'movies',
  'cinema',
  'store',
  'stores',
  'shop',
  'market',
  'supermarket',
  'gas',
  'fuel',
  'station',
  'groceries',
  'grocery',
  'food',
  'rent',
  'subscription',
  'membership',
  'recharge',
  'purchase',
  'order',
  'ride',
  'trip',
  'ticket',
  'tickets',
  'car',
  'power',
  'electric',
  'electricity',
  'energy',
  'internet',
  'wifi',
  'phone',
  'mobile',
  'insurance',
  'loan',
  'service',
  'services',
  'shopping',
  'restaurant',
  'pharmacy',
  'delivery',
  'fee',
  'fees',
  'charge',
  'charges',
  'refill',
  'renewal',
  'plan',
  'breakfast',
  'brunch',
  'lunch',
  'dinner',
]);

/** Everyday words that on their own never name a brand ("Room Rent", "Monthly Fee"). */
const FILLER_WORDS = new Set([
  ...TRAILING_WORDS,
  'room',
  'house',
  'home',
  'monthly',
  'weekly',
  'yearly',
  'annual',
  'daily',
  'my',
  'the',
  'a',
  'an',
  'for',
  'and',
  'of',
  'new',
  'old',
  'misc',
  'other',
  'expense',
  'expenses',
  'stuff',
  'things',
  'items',
  'item',
  'ai',
  'online',
  'cash',
  'tip',
  'tips',
  'gift',
  'family',
  'kids',
  'water',
  'snack',
  'snacks',
  'drinks',
  'party',
  'friends',
  'office',
  'work',
  'school',
  'class',
  'course',
  'books',
  'medicine',
  'doctor',
  'salary',
  'income',
  'transfer',
  'deposit',
  'atm',
  'withdrawal',
  'interest',
  'tax',
  'taxes',
  'repair',
  'parking',
  'toll',
  'laundry',
  'cleaning',
  'haircut',
  'gym',
  'dues',
  'donation',
  'charity',
  'temple',
  'church',
  'rice',
  'vegetables',
  'dining',
  'utilities',
  'housing',
  'transport',
  'travel',
  'education',
  'medication',
  'medicines',
  'entertainment',
  'household',
  'personal',
  'groceries',
  'grocery',
  'shopping',
  'debit',
  'credit',
  'card',
  'bank',
  'weekend',
  'trip',
  'vacation',
  'holiday',
  'christmas',
  'birthday',
  'anniversary',
]);

const MONTH_RE = /\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\b/;

/** Cache key for a name ("Hy Vee" and "hy-vee" share one lookup). */
export function lookupKey(name: string): string {
  return compact(name);
}

function compact(text: string): string {
  return normalizeText(text)
    .replace(/^the\s+/, '')
    .replace(/\s+(?:inc|llc|ltd|co|corp|corporation|company|group|stores?)\.?$/, '')
    .replace(/[^a-z0-9]+/g, '');
}

const singular = (s: string) => s.replace(/s$/, '');

/** True when two names are the same brand, ignoring case, spacing, punctuation and a plural "s". */
export function sameBrandName(a: string, b: string): boolean {
  const x = compact(a);
  const y = compact(b);
  return !!x && !!y && (x === y || singular(x) === singular(y));
}

/** "Ameren Power Bill" → "Ameren", "Gqt Movie" → "Gqt", "Nissan Car Emi" → "Nissan". */
export function brandPart(name: string): string {
  const words = normalizeText(name).split(' ').filter(Boolean);
  while (words.length > 1 && TRAILING_WORDS.has(words[words.length - 1]!)) words.pop();
  return words.join(' ');
}

/** Whether a description could be a brand worth looking up (debits only; callers check the type). */
export function shouldLookUpBrand(name: string | null | undefined): boolean {
  const text = normalizeText(name);
  if (text.length < 3 || text.length > 40) return false;
  const words = text.split(' ');
  if (words.length > 4) return false;
  // Dates and ranges ("Nov 22- Dec 5"), amounts, plain numbers.
  if (/^\d/.test(text) || (MONTH_RE.test(text) && /\d/.test(text))) return false;
  // Only everyday words and named items left ("Room Rent", "Coffee Mug", "Ice Cream"): not a brand.
  const rest = withoutItemWords(text)
    .split(' ')
    .filter((w) => w && !FILLER_WORDS.has(w));
  return rest.length > 0;
}

/** Names to search for, most specific first: the full name, then without trailing words. */
export function brandQueries(name: string): string[] {
  const full = normalizeText(name);
  const brand = brandPart(name);
  return brand && brand !== full ? [full, brand] : [full];
}

export interface BrandCandidate {
  name: string;
  domain: string;
}

/** Whether a web address is the brand's name ("hy-vee.com" for "Hy Vee"). */
const domainIsName = (domain: string, query: string) => sameBrandName(domain.split('.')[0]!, query);

/**
 * The company whose name is the brand we asked for; anything looser is
 * rejected. Small businesses often share a name ("Shorty's"), so when several
 * companies match, only one whose web address is the name itself counts
 * ("First Watch" → firstwatch.com). No logo is better than a stranger's.
 */
export function pickBrand(results: readonly BrandCandidate[], queries: readonly string[]): BrandCandidate | null {
  for (const query of queries) {
    const hits = results.filter((r) => sameBrandName(r.name, query));
    const hit = hits.find((r) => domainIsName(r.domain, query)) ?? (hits.length === 1 ? hits[0] : undefined);
    if (hit) return hit;
  }
  return null;
}
