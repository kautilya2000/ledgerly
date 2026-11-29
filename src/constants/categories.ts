import type { CategoryHue } from '@/theme';
import type { TransactionType } from '@/types/database';

/**
 * Client copy of the system categories seeded in supabase/schema.sql.
 * Used for offline voice parsing, instant UI before the categories query
 * resolves, and as the visual fallback for custom categories.
 * `icon` is a lucide-react-native component name.
 */
export interface SystemCategory {
  slug: string;
  name: string;
  type: TransactionType;
  icon: string;
  hue: CategoryHue;
}

export const DEBIT_CATEGORIES = [
  { slug: 'fuel', name: 'Fuel', type: 'debit', icon: 'Fuel', hue: 'amber' },
  { slug: 'medication', name: 'Medication', type: 'debit', icon: 'Pill', hue: 'emerald' },
  { slug: 'groceries', name: 'Groceries', type: 'debit', icon: 'ShoppingCart', hue: 'blue' },
  { slug: 'dining', name: 'Dining', type: 'debit', icon: 'Utensils', hue: 'coral' },
  { slug: 'utilities', name: 'Utilities & Bills', type: 'debit', icon: 'Zap', hue: 'purple' },
  { slug: 'rent', name: 'Rent & Housing', type: 'debit', icon: 'Home', hue: 'indigo' },
  { slug: 'transport', name: 'Transport', type: 'debit', icon: 'Car', hue: 'sky' },
  { slug: 'shopping', name: 'Shopping', type: 'debit', icon: 'ShoppingBag', hue: 'pink' },
  { slug: 'entertainment', name: 'Entertainment', type: 'debit', icon: 'Clapperboard', hue: 'violet' },
  { slug: 'travel', name: 'Travel', type: 'debit', icon: 'Plane', hue: 'cyan' },
  { slug: 'education', name: 'Education', type: 'debit', icon: 'GraduationCap', hue: 'teal' },
  { slug: 'other_expense', name: 'Other Expense', type: 'debit', icon: 'CircleDashed', hue: 'slate' },
] as const satisfies readonly SystemCategory[];

export const CREDIT_CATEGORIES = [
  { slug: 'salary', name: 'Salary', type: 'credit', icon: 'Wallet', hue: 'green' },
  { slug: 'freelance', name: 'Freelance', type: 'credit', icon: 'Briefcase', hue: 'green' },
  { slug: 'investment', name: 'Investment', type: 'credit', icon: 'TrendingUp', hue: 'green' },
  { slug: 'other_income', name: 'Other Income', type: 'credit', icon: 'ArrowDownLeft', hue: 'green' },
] as const satisfies readonly SystemCategory[];

export const SYSTEM_CATEGORIES: readonly SystemCategory[] = [...DEBIT_CATEGORIES, ...CREDIT_CATEGORIES];

export type SystemCategorySlug = (typeof DEBIT_CATEGORIES)[number]['slug'] | (typeof CREDIT_CATEGORIES)[number]['slug'];

export const DEFAULT_CATEGORY_SLUG: Record<TransactionType, SystemCategorySlug> = {
  debit: 'other_expense',
  credit: 'other_income',
};

const bySlug = new Map(SYSTEM_CATEGORIES.map((c) => [c.slug, c]));

export function getSystemCategory(slug: string | null | undefined): SystemCategory | undefined {
  return slug ? bySlug.get(slug) : undefined;
}
