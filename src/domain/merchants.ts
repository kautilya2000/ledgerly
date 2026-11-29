import { FAVICON_ENDPOINT, FAVICON_SIZE } from '@/constants/config';
import type { SystemCategorySlug } from '@/constants/categories';

import { keywordRegex, normalizeText, titleCase } from './text';

export interface KnownMerchant {
  /** Canonical display name. */
  name: string;
  domain: string;
  category: SystemCategorySlug;
  /** Extra spellings people type or say ("sams", "wally world"). The name is always included. */
  aliases?: readonly string[];
}

/**
 * Merchants with a known website, so their logo can be fetched from Google's
 * free favicon service. Covers common US and Indian brands (the app's two
 * main currencies); anything else falls back to the category icon.
 */
export const KNOWN_MERCHANTS: readonly KnownMerchant[] = [
  // Groceries & wholesale
  { name: "Sam's Club", domain: 'samsclub.com', category: 'groceries', aliases: ['sams club', 'sams'] },
  { name: 'Costco', domain: 'costco.com', category: 'groceries' },
  { name: 'Walmart', domain: 'walmart.com', category: 'groceries', aliases: ['wal-mart', 'wal mart'] },
  { name: 'Kroger', domain: 'kroger.com', category: 'groceries' },
  { name: 'Whole Foods', domain: 'wholefoodsmarket.com', category: 'groceries', aliases: ['whole foods market'] },
  { name: "Trader Joe's", domain: 'traderjoes.com', category: 'groceries', aliases: ['trader joes'] },
  { name: 'Aldi', domain: 'aldi.us', category: 'groceries' },
  { name: 'Publix', domain: 'publix.com', category: 'groceries' },
  { name: 'Safeway', domain: 'safeway.com', category: 'groceries' },
  { name: 'H-E-B', domain: 'heb.com', category: 'groceries', aliases: ['heb'] },
  { name: 'Wegmans', domain: 'wegmans.com', category: 'groceries' },
  { name: 'Instacart', domain: 'instacart.com', category: 'groceries' },
  { name: 'BigBasket', domain: 'bigbasket.com', category: 'groceries', aliases: ['big basket'] },
  { name: 'DMart', domain: 'dmartindia.com', category: 'groceries', aliases: ['d mart', 'd-mart'] },
  { name: 'Blinkit', domain: 'blinkit.com', category: 'groceries' },
  { name: 'Zepto', domain: 'zeptonow.com', category: 'groceries' },

  // Fuel
  { name: 'Shell', domain: 'shell.com', category: 'fuel' },
  { name: 'Chevron', domain: 'chevron.com', category: 'fuel' },
  { name: 'Exxon', domain: 'exxon.com', category: 'fuel', aliases: ['exxonmobil', 'exxon mobil'] },
  { name: 'Mobil', domain: 'mobil.com', category: 'fuel' },
  { name: 'BP', domain: 'bp.com', category: 'fuel' },
  { name: 'Valero', domain: 'valero.com', category: 'fuel' },
  { name: 'Circle K', domain: 'circlek.com', category: 'fuel' },
  { name: 'Speedway', domain: 'speedway.com', category: 'fuel' },
  { name: 'Marathon', domain: 'marathonpetroleum.com', category: 'fuel' },
  { name: 'Wawa', domain: 'wawa.com', category: 'fuel' },
  { name: 'Indian Oil', domain: 'iocl.com', category: 'fuel', aliases: ['indianoil', 'iocl'] },
  { name: 'Bharat Petroleum', domain: 'bharatpetroleum.in', category: 'fuel', aliases: ['bpcl'] },
  { name: 'HP Petrol', domain: 'hindustanpetroleum.com', category: 'fuel', aliases: ['hpcl', 'hindustan petroleum'] },

  // Medication & healthcare
  { name: 'CVS Pharmacy', domain: 'cvs.com', category: 'medication', aliases: ['cvs'] },
  { name: 'Walgreens', domain: 'walgreens.com', category: 'medication' },
  { name: 'Rite Aid', domain: 'riteaid.com', category: 'medication' },
  { name: 'Apollo Pharmacy', domain: 'apollopharmacy.in', category: 'medication', aliases: ['apollo'] },
  { name: 'PharmEasy', domain: 'pharmeasy.in', category: 'medication', aliases: ['pharm easy'] },
  { name: '1mg', domain: '1mg.com', category: 'medication', aliases: ['tata 1mg'] },

  // Dining
  { name: 'Starbucks', domain: 'starbucks.com', category: 'dining' },
  { name: "McDonald's", domain: 'mcdonalds.com', category: 'dining', aliases: ['mcdonalds', 'mcd'] },
  { name: 'Chipotle', domain: 'chipotle.com', category: 'dining' },
  { name: 'Subway', domain: 'subway.com', category: 'dining' },
  { name: "Domino's", domain: 'dominos.com', category: 'dining', aliases: ['dominos'] },
  { name: 'Pizza Hut', domain: 'pizzahut.com', category: 'dining' },
  { name: 'Taco Bell', domain: 'tacobell.com', category: 'dining' },
  { name: "Wendy's", domain: 'wendys.com', category: 'dining', aliases: ['wendys'] },
  { name: 'Burger King', domain: 'bk.com', category: 'dining' },
  { name: "Dunkin'", domain: 'dunkindonuts.com', category: 'dining', aliases: ['dunkin', 'dunkin donuts'] },
  { name: 'Chick-fil-A', domain: 'chick-fil-a.com', category: 'dining', aliases: ['chick fil a', 'chickfila'] },
  { name: 'Panera', domain: 'panerabread.com', category: 'dining', aliases: ['panera bread'] },
  { name: 'DoorDash', domain: 'doordash.com', category: 'dining', aliases: ['door dash'] },
  { name: 'Uber Eats', domain: 'ubereats.com', category: 'dining', aliases: ['ubereats'] },
  { name: 'Grubhub', domain: 'grubhub.com', category: 'dining', aliases: ['grub hub'] },
  { name: 'Swiggy', domain: 'swiggy.com', category: 'dining' },
  { name: 'Zomato', domain: 'zomato.com', category: 'dining' },

  // Transport
  { name: 'Uber', domain: 'uber.com', category: 'transport' },
  { name: 'Lyft', domain: 'lyft.com', category: 'transport' },
  { name: 'Ola', domain: 'olacabs.com', category: 'transport', aliases: ['ola cabs'] },
  { name: 'Rapido', domain: 'rapido.bike', category: 'transport' },

  // Shopping
  { name: 'Amazon', domain: 'amazon.com', category: 'shopping', aliases: ['amzn', 'amazon.com'] },
  { name: 'Target', domain: 'target.com', category: 'shopping' },
  { name: 'Best Buy', domain: 'bestbuy.com', category: 'shopping', aliases: ['bestbuy'] },
  { name: 'Home Depot', domain: 'homedepot.com', category: 'shopping', aliases: ['the home depot'] },
  { name: "Lowe's", domain: 'lowes.com', category: 'shopping', aliases: ['lowes'] },
  { name: 'IKEA', domain: 'ikea.com', category: 'shopping' },
  { name: 'Apple', domain: 'apple.com', category: 'shopping', aliases: ['apple store'] },
  { name: 'eBay', domain: 'ebay.com', category: 'shopping' },
  { name: 'Etsy', domain: 'etsy.com', category: 'shopping' },
  { name: 'Flipkart', domain: 'flipkart.com', category: 'shopping' },
  { name: 'Myntra', domain: 'myntra.com', category: 'shopping' },

  // Utilities & bills
  { name: 'Xfinity', domain: 'xfinity.com', category: 'utilities', aliases: ['comcast'] },
  { name: 'Verizon', domain: 'verizon.com', category: 'utilities' },
  { name: 'AT&T', domain: 'att.com', category: 'utilities', aliases: ['at&t', 'att', 'at and t'] },
  { name: 'T-Mobile', domain: 't-mobile.com', category: 'utilities', aliases: ['tmobile', 't mobile'] },
  { name: 'Spectrum', domain: 'spectrum.com', category: 'utilities' },
  { name: 'PG&E', domain: 'pge.com', category: 'utilities', aliases: ['pge', 'pg&e'] },
  { name: 'Con Edison', domain: 'coned.com', category: 'utilities', aliases: ['coned', 'con ed'] },
  { name: 'Duke Energy', domain: 'duke-energy.com', category: 'utilities' },
  { name: 'Jio', domain: 'jio.com', category: 'utilities', aliases: ['reliance jio'] },
  { name: 'Airtel', domain: 'airtel.in', category: 'utilities' },

  // Entertainment
  { name: 'Netflix', domain: 'netflix.com', category: 'entertainment' },
  { name: 'Spotify', domain: 'spotify.com', category: 'entertainment' },
  { name: 'Disney+', domain: 'disneyplus.com', category: 'entertainment', aliases: ['disney plus'] },
  { name: 'Hulu', domain: 'hulu.com', category: 'entertainment' },
  { name: 'YouTube', domain: 'youtube.com', category: 'entertainment', aliases: ['youtube premium'] },
  { name: 'AMC Theatres', domain: 'amctheatres.com', category: 'entertainment', aliases: ['amc'] },
  { name: 'Steam', domain: 'steampowered.com', category: 'entertainment' },
  { name: 'BookMyShow', domain: 'bookmyshow.com', category: 'entertainment', aliases: ['book my show'] },

  // Travel
  { name: 'Delta', domain: 'delta.com', category: 'travel', aliases: ['delta airlines'] },
  { name: 'United Airlines', domain: 'united.com', category: 'travel', aliases: ['united'] },
  { name: 'American Airlines', domain: 'aa.com', category: 'travel' },
  { name: 'Southwest', domain: 'southwest.com', category: 'travel', aliases: ['southwest airlines'] },
  { name: 'Airbnb', domain: 'airbnb.com', category: 'travel' },
  { name: 'Marriott', domain: 'marriott.com', category: 'travel' },
  { name: 'Hilton', domain: 'hilton.com', category: 'travel' },
  { name: 'Expedia', domain: 'expedia.com', category: 'travel' },
  { name: 'Booking.com', domain: 'booking.com', category: 'travel', aliases: ['booking'] },
  { name: 'IndiGo', domain: 'goindigo.in', category: 'travel', aliases: ['indigo'] },
  { name: 'IRCTC', domain: 'irctc.co.in', category: 'travel' },
  { name: 'MakeMyTrip', domain: 'makemytrip.com', category: 'travel', aliases: ['make my trip'] },

  // Education
  { name: 'Udemy', domain: 'udemy.com', category: 'education' },
  { name: 'Coursera', domain: 'coursera.org', category: 'education' },
  { name: 'Duolingo', domain: 'duolingo.com', category: 'education' },
] as const;

const matchers = KNOWN_MERCHANTS.map((m) => ({ merchant: m, regex: keywordRegex([m.name, ...(m.aliases ?? [])]) }));
// Longer names first so "Uber Eats" wins over "Uber" and "Sam's Club" over "Sams".
matchers.sort((a, b) => b.merchant.name.length - a.merchant.name.length);

/** Find a known merchant mentioned anywhere in the text ("$50 at sams club for gas"). */
export function findKnownMerchant(text: string | null | undefined): KnownMerchant | undefined {
  const normalized = normalizeText(text);
  if (!normalized) return undefined;
  return matchers.find(({ regex }) => regex.test(normalized))?.merchant;
}

const DOMAIN_RE = /^(?:https?:\/\/)?(?:www\.)?([a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,})(?:\/.*)?$/i;

/** "acme.com", "https://www.acme.com/pay" → "acme.com" */
export function extractDomain(text: string | null | undefined): string | null {
  const m = (text ?? '').trim().match(DOMAIN_RE);
  return m?.[1]?.toLowerCase() ?? null;
}

export interface ResolvedMerchant {
  /** Display name, canonicalised for known merchants ("sams club" → "Sam's Club"). */
  name: string;
  domain: string | null;
  /** Category the merchant usually implies, if known. */
  category: SystemCategorySlug | null;
  known: boolean;
}

/** Resolve user/voice input to a display name, logo domain and default category. */
export function resolveMerchant(input: string | null | undefined): ResolvedMerchant | null {
  const raw = (input ?? '').trim();
  if (!raw) return null;

  const known = findKnownMerchant(raw);
  // Only canonicalise when the input *is* the merchant, not a sentence that mentions it.
  if (known && normalizeText(raw).split(' ').length <= normalizeText(known.name).split(' ').length + 1) {
    return { name: known.name, domain: known.domain, category: known.category, known: true };
  }

  const domain = extractDomain(raw);
  if (domain) {
    const label = domain.split('.')[0] ?? domain;
    return { name: titleCase(label), domain, category: null, known: false };
  }

  return {
    name: titleCase(raw),
    domain: known?.domain ?? null,
    category: known?.category ?? null,
    known: Boolean(known),
  };
}

/** Google's free favicon endpoint (no key, no quota for normal use). */
export function faviconUrl(domain: string, size: number = FAVICON_SIZE): string {
  return `${FAVICON_ENDPOINT}?domain=${encodeURIComponent(domain)}&sz=${size}`;
}

/** Names offered as quick suggestions in the entry form. */
export function suggestMerchants(query: string, recent: readonly string[], limit = 6): string[] {
  const q = normalizeText(query);
  const pool = [...recent, ...KNOWN_MERCHANTS.map((m) => m.name)];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const name of pool) {
    const key = normalizeText(name);
    if (seen.has(key)) continue;
    seen.add(key);
    if (!q || key.includes(q) || key.replace(/'/g, '').includes(q.replace(/'/g, ''))) out.push(name);
    if (out.length >= limit) break;
  }
  return out;
}

/** Mirrors the transactions.merchant_domain CHECK constraint in schema.sql. */
const STORABLE_DOMAIN_RE = /^[a-z0-9.-]+\.[a-z]{2,}$/;

/** Logo domain to store with a new debit, or null when the merchant is unknown. */
export function domainForInsert(merchant: string | null | undefined): string | null {
  const domain = resolveMerchant(merchant)?.domain ?? null;
  return domain && STORABLE_DOMAIN_RE.test(domain) ? domain : null;
}
