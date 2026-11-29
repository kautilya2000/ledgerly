import { supabase } from '@/lib/supabase';
import type { Category } from '@/types/domain';

import { toAppError } from './errors';

/** System categories plus the user's and their households' custom ones (RLS decides). */
export async function fetchCategories(): Promise<Category[]> {
  const { data, error } = await supabase
    .from('categories')
    .select('*')
    .order('type', { ascending: false })
    .order('sort_order', { ascending: true })
    .order('name', { ascending: true });
  if (error) throw toAppError(error);
  return data ?? [];
}
