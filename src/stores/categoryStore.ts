import { create } from 'zustand';

import { DEFAULT_CATEGORY_SLUG } from '@/constants/categories';
import { fetchCategories } from '@/services/categories';
import type { TransactionType } from '@/types/database';
import type { Category } from '@/types/domain';

interface CategoryState {
  categories: Category[];
  loaded: boolean;
  load: () => Promise<Category[]>;
  reset: () => void;
}

let inflight: Promise<Category[]> | null = null;

export const useCategoryStore = create<CategoryState>((set, get) => ({
  categories: [],
  loaded: false,

  load: async () => {
    if (inflight) return inflight;
    inflight = fetchCategories()
      .then((categories) => {
        set({ categories, loaded: true });
        return categories;
      })
      .finally(() => {
        inflight = null;
      });
    return inflight;
  },

  reset: () => set({ categories: [], loaded: false }),
}));

/** Categories for one transaction type, system ones first in seed order. */
export function categoriesOfType(categories: Category[], type: TransactionType): Category[] {
  return categories.filter((c) => c.type === type);
}

/**
 * Resolve a slug to a category row for inserts (which need the uuid).
 * Prefers the user's own custom category with that slug, then the system one,
 * then the type's "Other" category.
 */
export async function resolveCategoryId(slug: string, type: TransactionType): Promise<string> {
  const state = useCategoryStore.getState();
  const categories = state.loaded ? state.categories : await state.load();
  const candidates = categories.filter((c) => c.type === type);
  const match =
    candidates.find((c) => c.slug === slug && !c.is_system) ??
    candidates.find((c) => c.slug === slug) ??
    candidates.find((c) => c.slug === DEFAULT_CATEGORY_SLUG[type]);
  if (!match) throw new Error('Categories are missing — run supabase/schema.sql to seed them.');
  return match.id;
}
