import { FAVICON_ENDPOINT, FAVICON_FALLBACK_ENDPOINT, FAVICON_SIZE } from '@/constants/config';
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
  {
    name: "Sam's Club",
    domain: 'samsclub.com',
    category: 'groceries',
    aliases: ['sams club', 'sams', "sam's gas", "sam's fuel"],
  },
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
  {
    name: 'Hy-Vee',
    domain: 'hy-vee.com',
    category: 'groceries',
    aliases: ['hyvee', 'hy vee', 'high vee', 'hi-vee', 'hi vee'],
  },
  { name: 'Fareway', domain: 'fareway.com', category: 'groceries' },
  { name: 'Meijer', domain: 'meijer.com', category: 'groceries' },
  { name: 'Albertsons', domain: 'albertsons.com', category: 'groceries' },
  { name: 'Food Lion', domain: 'foodlion.com', category: 'groceries' },
  { name: 'Sprouts', domain: 'sprouts.com', category: 'groceries', aliases: ['sprouts farmers market'] },
  { name: 'Giant Eagle', domain: 'gianteagle.com', category: 'groceries' },
  { name: 'Stop & Shop', domain: 'stopandshop.com', category: 'groceries', aliases: ['stop and shop'] },
  { name: 'Patel Brothers', domain: 'patelbros.com', category: 'groceries', aliases: ['patel bros', 'patel brothers'] },
  { name: 'Dollar General', domain: 'dollargeneral.com', category: 'groceries' },
  { name: 'Dollar Tree', domain: 'dollartree.com', category: 'shopping' },
  { name: 'Lidl', domain: 'lidl.com', category: 'groceries' },
  { name: 'Rewe', domain: 'rewe.de', category: 'groceries' },
  { name: 'Edeka', domain: 'edeka.de', category: 'groceries' },
  { name: 'Kaufland', domain: 'kaufland.de', category: 'groceries' },
  { name: 'Netto', domain: 'netto-online.de', category: 'groceries' },
  { name: 'Penny', domain: 'penny.de', category: 'groceries' },
  { name: 'dm', domain: 'dm.de', category: 'shopping', aliases: ['dm drogerie'] },
  { name: 'Rossmann', domain: 'rossmann.de', category: 'shopping' },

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
  { name: "Casey's", domain: 'caseys.com', category: 'fuel', aliases: ['caseys'] },
  { name: 'Kwik Trip', domain: 'kwiktrip.com', category: 'fuel', aliases: ['kwiktrip', 'kwik star', 'kwikstar'] },
  { name: 'QuikTrip', domain: 'quiktrip.com', category: 'fuel', aliases: ['quik trip', 'qt'] },
  { name: 'Kum & Go', domain: 'kumandgo.com', category: 'fuel', aliases: ['kum and go'] },
  { name: "Love's", domain: 'loves.com', category: 'fuel', aliases: ['loves travel stop'] },
  { name: 'Pilot Flying J', domain: 'pilotflyingj.com', category: 'fuel', aliases: ['flying j', 'pilot flying j'] },
  { name: 'Phillips 66', domain: 'phillips66.com', category: 'fuel', aliases: ['phillips sixty six'] },
  { name: 'Conoco', domain: 'conoco.com', category: 'fuel' },
  { name: 'Sinclair', domain: 'sinclairoil.com', category: 'fuel' },
  { name: 'Sunoco', domain: 'sunoco.com', category: 'fuel' },
  { name: 'Citgo', domain: 'citgo.com', category: 'fuel' },
  { name: 'Sheetz', domain: 'sheetz.com', category: 'fuel' },
  { name: 'Aral', domain: 'aral.de', category: 'fuel' },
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
  { name: 'Panda Express', domain: 'pandaexpress.com', category: 'dining', aliases: ['panda'] },
  { name: 'Olive Garden', domain: 'olivegarden.com', category: 'dining' },
  { name: 'KFC', domain: 'kfc.com', category: 'dining' },
  { name: 'Popeyes', domain: 'popeyes.com', category: 'dining' },
  { name: "Culver's", domain: 'culvers.com', category: 'dining', aliases: ['culvers'] },
  { name: "Raising Cane's", domain: 'raisingcanes.com', category: 'dining', aliases: ['raising canes', 'canes'] },
  { name: 'Five Guys', domain: 'fiveguys.com', category: 'dining' },
  { name: 'Dairy Queen', domain: 'dairyqueen.com', category: 'dining', aliases: ['dq'] },
  { name: 'Sonic Drive-In', domain: 'sonicdrivein.com', category: 'dining', aliases: ['sonic drive in'] },
  { name: "Arby's", domain: 'arbys.com', category: 'dining', aliases: ['arbys'] },
  { name: 'Texas Roadhouse', domain: 'texasroadhouse.com', category: 'dining' },
  { name: 'Buffalo Wild Wings', domain: 'buffalowildwings.com', category: 'dining', aliases: ['bdubs', 'b dubs'] },
  { name: "Jimmy John's", domain: 'jimmyjohns.com', category: 'dining', aliases: ['jimmy johns'] },
  { name: "Jersey Mike's", domain: 'jerseymikes.com', category: 'dining', aliases: ['jersey mikes'] },
  { name: "Papa John's", domain: 'papajohns.com', category: 'dining', aliases: ['papa johns'] },
  { name: 'Little Caesars', domain: 'littlecaesars.com', category: 'dining', aliases: ['little caesar'] },
  { name: 'Dutch Bros', domain: 'dutchbros.com', category: 'dining', aliases: ['dutch brothers'] },
  { name: 'Tim Hortons', domain: 'timhortons.com', category: 'dining', aliases: ['tims'] },

  // Transport
  { name: 'Uber', domain: 'uber.com', category: 'transport' },
  { name: 'Lyft', domain: 'lyft.com', category: 'transport' },
  { name: 'Ola', domain: 'olacabs.com', category: 'transport', aliases: ['ola cabs'] },
  { name: 'Rapido', domain: 'rapido.bike', category: 'transport' },

  // Cars: payments, service and dealers
  { name: 'Nissan', domain: 'nissanusa.com', category: 'transport' },
  { name: 'Toyota', domain: 'toyota.com', category: 'transport' },
  { name: 'Honda', domain: 'honda.com', category: 'transport' },
  { name: 'Ford', domain: 'ford.com', category: 'transport' },
  { name: 'Chevrolet', domain: 'chevrolet.com', category: 'transport', aliases: ['chevy'] },
  { name: 'Hyundai', domain: 'hyundaiusa.com', category: 'transport' },
  { name: 'Kia', domain: 'kia.com', category: 'transport' },
  { name: 'Tesla', domain: 'tesla.com', category: 'transport' },
  { name: 'BMW', domain: 'bmw.com', category: 'transport' },
  {
    name: 'Mercedes-Benz',
    domain: 'mercedes-benz.com',
    category: 'transport',
    aliases: ['mercedes', 'mercedes benz', 'benz'],
  },
  { name: 'Audi', domain: 'audi.com', category: 'transport' },
  { name: 'Volkswagen', domain: 'vw.com', category: 'transport', aliases: ['vw'] },
  { name: 'Subaru', domain: 'subaru.com', category: 'transport' },
  { name: 'Mazda', domain: 'mazdausa.com', category: 'transport' },
  { name: 'Jeep', domain: 'jeep.com', category: 'transport' },
  { name: 'Lexus', domain: 'lexus.com', category: 'transport' },
  { name: 'Jiffy Lube', domain: 'jiffylube.com', category: 'transport' },
  { name: 'Firestone', domain: 'firestonecompleteautocare.com', category: 'transport' },
  { name: 'Discount Tire', domain: 'discounttire.com', category: 'transport' },
  { name: 'AutoZone', domain: 'autozone.com', category: 'transport', aliases: ['auto zone'] },
  { name: "O'Reilly Auto Parts", domain: 'oreillyauto.com', category: 'transport', aliases: ["o'reilly", 'oreilly'] },
  { name: 'Advance Auto Parts', domain: 'advanceautoparts.com', category: 'transport' },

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
  { name: 'Menards', domain: 'menards.com', category: 'shopping' },
  { name: 'Ace Hardware', domain: 'acehardware.com', category: 'shopping' },
  { name: "Kohl's", domain: 'kohls.com', category: 'shopping', aliases: ['kohls'] },
  { name: "Macy's", domain: 'macys.com', category: 'shopping', aliases: ['macys'] },
  { name: 'TJ Maxx', domain: 'tjmaxx.com', category: 'shopping', aliases: ['tj maxx', 'tjmaxx', 't j maxx'] },
  { name: 'Marshalls', domain: 'marshalls.com', category: 'shopping' },
  { name: 'Old Navy', domain: 'oldnavy.com', category: 'shopping' },
  { name: 'Nike', domain: 'nike.com', category: 'shopping' },
  { name: 'Adidas', domain: 'adidas.com', category: 'shopping' },
  { name: 'Sephora', domain: 'sephora.com', category: 'shopping' },
  { name: 'Ulta', domain: 'ulta.com', category: 'shopping', aliases: ['ulta beauty'] },
  { name: 'Bath & Body Works', domain: 'bathandbodyworks.com', category: 'shopping', aliases: ['bath and body works'] },
  { name: 'Michaels', domain: 'michaels.com', category: 'shopping' },
  { name: 'Hobby Lobby', domain: 'hobbylobby.com', category: 'shopping' },
  { name: 'Petco', domain: 'petco.com', category: 'shopping' },
  { name: 'PetSmart', domain: 'petsmart.com', category: 'shopping', aliases: ['pet smart'] },
  { name: 'Samsung', domain: 'samsung.com', category: 'shopping' },
  { name: 'Google Store', domain: 'store.google.com', category: 'shopping', aliases: ['google pixel'] },
  { name: 'MediaMarkt', domain: 'mediamarkt.de', category: 'shopping', aliases: ['media markt'] },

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
  {
    name: 'MidAmerican Energy',
    domain: 'midamericanenergy.com',
    category: 'utilities',
    aliases: ['midamerican', 'mid american'],
  },
  { name: 'Mint Mobile', domain: 'mintmobile.com', category: 'utilities' },
  { name: 'Cricket Wireless', domain: 'cricketwireless.com', category: 'utilities' },
  { name: 'Google Fi', domain: 'fi.google.com', category: 'utilities' },
  { name: 'Mediacom', domain: 'mediacomcable.com', category: 'utilities' },
  { name: 'State Farm', domain: 'statefarm.com', category: 'utilities' },
  { name: 'Geico', domain: 'geico.com', category: 'utilities' },
  { name: 'Progressive', domain: 'progressive.com', category: 'utilities' },

  // Entertainment
  { name: 'Netflix', domain: 'netflix.com', category: 'entertainment' },
  { name: 'Spotify', domain: 'spotify.com', category: 'entertainment' },
  { name: 'Disney+', domain: 'disneyplus.com', category: 'entertainment', aliases: ['disney plus'] },
  { name: 'Hulu', domain: 'hulu.com', category: 'entertainment' },
  { name: 'YouTube', domain: 'youtube.com', category: 'entertainment', aliases: ['youtube premium'] },
  { name: 'AMC Theatres', domain: 'amctheatres.com', category: 'entertainment', aliases: ['amc'] },
  { name: 'Steam', domain: 'steampowered.com', category: 'entertainment' },
  { name: 'BookMyShow', domain: 'bookmyshow.com', category: 'entertainment', aliases: ['book my show'] },
  { name: 'Prime Video', domain: 'primevideo.com', category: 'entertainment', aliases: ['amazon prime video'] },
  { name: 'Apple TV', domain: 'tv.apple.com', category: 'entertainment', aliases: ['apple tv plus', 'apple tv+'] },
  { name: 'Paramount+', domain: 'paramountplus.com', category: 'entertainment', aliases: ['paramount plus'] },
  { name: 'PlayStation', domain: 'playstation.com', category: 'entertainment', aliases: ['psn', 'ps plus'] },
  { name: 'Xbox', domain: 'xbox.com', category: 'entertainment' },
  { name: 'Nintendo', domain: 'nintendo.com', category: 'entertainment' },
  { name: 'Planet Fitness', domain: 'planetfitness.com', category: 'entertainment' },
  { name: 'Ticketmaster', domain: 'ticketmaster.com', category: 'entertainment' },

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

/** Icons on a brand's own site, for sites neither Google nor DuckDuckGo has an icon for. */
const SITE_ICONS: Record<string, string> = {
  'mediacomcable.com': 'https://mediacomcable.com/.resources/mediacom-lm/themes/public/cms/assets/images/favicon.webp',
};

/** Second icon source, tried when Google has none: the site's own icon if listed, else DuckDuckGo's. */
export function faviconFallbackUrl(domain: string): string {
  return SITE_ICONS[domain] ?? `${FAVICON_FALLBACK_ENDPOINT}/${encodeURIComponent(domain)}.ico`;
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
