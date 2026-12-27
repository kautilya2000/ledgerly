import type { LucideIcon } from 'lucide-react-native';
import { HeartPulse } from 'lucide-react-native';

import { DEFAULT_CATEGORY_SLUG, getSystemCategory, type SystemCategorySlug } from '@/constants/categories';
import { categoryHues, type CategoryHue } from '@/theme';
import type { TransactionType } from '@/types/database';

import { CATEGORY_ICONS, iconByName } from './iconRegistry';
import { itemIconFits, itemIconFor } from './itemIcons';
import { findKnownMerchant } from './merchants';
import { keywordRegex, normalizeText } from './text';

/**
 * Keyword rules, checked in order — the first match wins. Order matters:
 *  - "gas bill" is a utility before "gas" is fuel;
 *  - fuel/pharmacy beat groceries, so "Sam's Club for fuel" → Fuel and
 *    "Walmart pharmacy" → Medication;
 *  - dining delivery apps beat transport ("Uber Eats" vs "Uber").
 */
const DEBIT_RULES: readonly { slug: SystemCategorySlug; keywords: readonly string[] }[] = [
  {
    slug: 'rent',
    keywords: ['rent', 'mortgage', 'landlord', 'lease', 'housing', 'hoa', 'property tax', 'apartment', 'maintenance fee'],
  },
  {
    slug: 'utilities',
    keywords: [
      'utility', 'utilities', 'utility bill', 'gas bill', 'electric', 'electricity', 'power bill', 'water bill', 'sewer',
      'internet', 'wifi', 'broadband', 'phone bill', 'mobile bill', 'cell phone', 'recharge', 'cable', 'trash',
      'comcast', 'xfinity', 'verizon', 'at&t', 't-mobile', 'spectrum', 'pg&e', 'con edison', 'duke energy', 'jio', 'airtel',
    ],
  },
  {
    slug: 'medication',
    keywords: [
      'medication', 'medications', 'medicine', 'medicines', 'meds', 'pharmacy', 'prescription', 'pills', 'pill',
      'doctor', 'hospital', 'clinic', 'dentist', 'dental', 'copay', 'urgent care', 'health', 'healthcare', 'vitamins',
      'cvs', 'walgreens', 'rite aid', 'apollo pharmacy', 'pharmeasy', '1mg',
    ],
  },
  {
    slug: 'fuel',
    keywords: [
      'fuel', 'gas', 'gasoline', 'petrol', 'diesel', 'gas station', 'fill up', 'ev charging', 'charging station',
      'shell', 'chevron', 'exxon', 'mobil', 'bp', 'valero', 'circle k', 'speedway', 'marathon', 'wawa',
      'indian oil', 'bharat petroleum', 'hp petrol',
    ],
  },
  {
    slug: 'dining',
    keywords: [
      'dining', 'restaurant', 'cafe', 'coffee', 'lunch', 'dinner', 'breakfast', 'brunch', 'takeout', 'take out',
      'food delivery', 'pizza', 'burger', 'sushi', 'bar', 'pub', 'snacks', 'eating out',
      'starbucks', "mcdonald's", 'chipotle', 'subway', "domino's", 'pizza hut', 'taco bell', "wendy's", 'burger king',
      "dunkin'", 'chick-fil-a', 'panera', 'doordash', 'uber eats', 'grubhub', 'swiggy', 'zomato',
    ],
  },
  {
    slug: 'groceries',
    keywords: [
      'grocery', 'groceries', 'supermarket', 'wholesale', 'produce', 'vegetables', 'milk',
      "sam's club", 'costco', 'walmart', 'kroger', 'whole foods', "trader joe's", 'aldi', 'publix', 'safeway',
      'h-e-b', 'wegmans', 'instacart', 'bigbasket', 'dmart', 'blinkit', 'zepto',
    ],
  },
  {
    slug: 'transport',
    keywords: [
      'transport', 'taxi', 'cab', 'ride', 'bus', 'train', 'metro', 'parking', 'toll', 'tolls',
      'car wash', 'car repair', 'oil change', 'auto', 'uber', 'lyft', 'ola', 'rapido',
    ],
  },
  {
    slug: 'travel',
    keywords: [
      'travel', 'flight', 'flights', 'airline', 'airfare', 'hotel', 'vacation', 'trip', 'airbnb', 'marriott', 'hilton',
      'expedia', 'booking.com', 'delta', 'united airlines', 'american airlines', 'southwest', 'indigo', 'irctc', 'makemytrip',
    ],
  },
  {
    slug: 'entertainment',
    keywords: [
      'entertainment', 'movie', 'movies', 'cinema', 'concert', 'tickets', 'streaming', 'subscription', 'games', 'gaming',
      'netflix', 'spotify', 'disney+', 'hulu', 'youtube', 'amc', 'steam', 'bookmyshow',
    ],
  },
  {
    slug: 'education',
    keywords: ['education', 'tuition', 'school', 'college', 'course', 'class', 'books', 'textbook', 'udemy', 'coursera', 'duolingo'],
  },
  {
    slug: 'shopping',
    keywords: [
      'shopping', 'clothes', 'clothing', 'shoes', 'electronics', 'gift', 'gifts', 'furniture', 'household items',
      'amazon', 'target', 'best buy', 'home depot', "lowe's", 'ikea', 'apple store', 'ebay', 'etsy', 'flipkart', 'myntra',
    ],
  },
];

const CREDIT_RULES: readonly { slug: SystemCategorySlug; keywords: readonly string[] }[] = [
  { slug: 'salary', keywords: ['salary', 'paycheck', 'pay check', 'payroll', 'wages', 'wage', 'stipend', 'pay day', 'payday', 'monthly pay'] },
  { slug: 'freelance', keywords: ['freelance', 'freelancing', 'client', 'invoice', 'consulting', 'contract', 'gig', 'side hustle', 'upwork', 'fiverr'] },
  { slug: 'investment', keywords: ['investment', 'dividend', 'dividends', 'interest', 'stock', 'stocks', 'shares', 'mutual fund', 'capital gains', 'crypto', 'rental income'] },
  { slug: 'other_income', keywords: ['refund', 'cashback', 'cash back', 'reimbursement', 'gift', 'bonus', 'prize', 'rebate'] },
];

const compiled = {
  debit: DEBIT_RULES.map((r) => ({ slug: r.slug, regex: keywordRegex(r.keywords) })),
  credit: CREDIT_RULES.map((r) => ({ slug: r.slug, regex: keywordRegex(r.keywords) })),
};

const HEALTH_VISIT_RE = keywordRegex(['doctor', 'hospital', 'clinic', 'dentist', 'dental', 'urgent care', 'copay', 'checkup']);

/**
 * Infer a system category from any free text (merchant, notes, voice transcript).
 * Returns null when nothing matched — callers pick their own default.
 */
export function inferCategorySlug(type: TransactionType, ...texts: (string | null | undefined)[]): SystemCategorySlug | null {
  const text = normalizeText(texts.filter(Boolean).join(' '));
  if (!text) return null;
  return compiled[type].find((r) => r.regex.test(text))?.slug ?? null;
}

/** Map a spoken/typed category label ("gas", "Medicine", "pay") to a system slug. */
export function categorySlugFromLabel(type: TransactionType, label: string | null | undefined): SystemCategorySlug {
  const normalized = normalizeText(label);
  const direct = normalized.replace(/[^a-z]+/g, '_');
  const system = getSystemCategory(direct);
  if (system && system.type === type) return system.slug as SystemCategorySlug;
  return inferCategorySlug(type, label) ?? DEFAULT_CATEGORY_SLUG[type];
}

export interface CategoryVisual {
  Icon: LucideIcon;
  hue: CategoryHue;
  label: string;
  slug: string;
}

export interface CategoryVisualInput {
  type: TransactionType;
  categorySlug?: string | null;
  categoryName?: string | null;
  /** Icon / color stored on custom categories. */
  categoryIcon?: string | null;
  categoryColor?: string | null;
  merchant?: string | null;
  notes?: string | null;
}

function isHue(value: string | null | undefined): value is CategoryHue {
  return !!value && (categoryHues as readonly string[]).includes(value);
}

function visualForSystem(slug: string, merchant?: string | null, notes?: string | null): CategoryVisual | null {
  const system = getSystemCategory(slug);
  if (!system) return null;
  let Icon = CATEGORY_ICONS[system.icon] ?? CATEGORY_ICONS.CircleDashed!;
  // Doctor / hospital visits get a pulse instead of a pill.
  if (slug === 'medication' && HEALTH_VISIT_RE.test(normalizeText(`${merchant ?? ''} ${notes ?? ''}`))) Icon = HeartPulse;
  return { Icon, hue: system.hue, label: system.name, slug };
}

/**
 * The CategoryIconEngine's brain: decide which symbol and color to show for a
 * transaction, using its category first and falling back to merchant/notes
 * keywords when the category is generic ("Other") or custom without visuals.
 */
export function resolveCategoryVisual(input: CategoryVisualInput): CategoryVisual {
  const visual = resolveBaseVisual(input);
  if (visual.custom) return visual.value;
  // "Coffee" gets a coffee mug, "pizza" a slice: the item named beats the category's own symbol,
  // when it's the kind of thing the category is for ("First Watch" under Dining keeps the fork and knife).
  const item = itemIconFor(input.merchant, input.notes);
  const generic = !input.categorySlug || input.categorySlug === DEFAULT_CATEGORY_SLUG[input.type];
  return item && itemIconFits(item, visual.value.slug, generic) ? { ...visual.value, Icon: item } : visual.value;
}

function resolveBaseVisual(input: CategoryVisualInput): { value: CategoryVisual; custom: boolean } {
  const result = (value: CategoryVisual, custom = false) => ({ value, custom });
  const { type, categorySlug, merchant, notes } = input;
  const isGeneric = !categorySlug || categorySlug === DEFAULT_CATEGORY_SLUG[type];

  if (categorySlug && !isGeneric) {
    const system = visualForSystem(categorySlug, merchant, notes);
    if (system) return result(system);

    // Custom category with its own icon/color: the user's choice, kept as is.
    const customIcon = iconByName(input.categoryIcon);
    if (customIcon && isHue(input.categoryColor)) {
      return result(
        { Icon: customIcon, hue: input.categoryColor, label: input.categoryName ?? 'Custom', slug: categorySlug },
        true,
      );
    }
  }

  // Keywords first, then the usual category of a known brand ("Nissan" → Transport).
  const inferred =
    inferCategorySlug(type, merchant, notes, isGeneric ? null : input.categoryName) ??
    (type === 'debit' ? (findKnownMerchant(merchant)?.category ?? null) : null);
  if (inferred) {
    const visual = visualForSystem(inferred, merchant, notes);
    if (visual) return result({ ...visual, label: input.categoryName ?? visual.label });
  }

  const fallback = visualForSystem(DEFAULT_CATEGORY_SLUG[type], merchant, notes)!;
  return result({ ...fallback, label: input.categoryName ?? fallback.label });
}
