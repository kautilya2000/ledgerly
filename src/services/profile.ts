import { supabase } from '@/lib/supabase';
import type { TablesUpdate } from '@/types/database';
import type { Profile } from '@/types/domain';

import { toAppError } from './errors';

export async function fetchProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
  if (error) throw toAppError(error);
  return data;
}

export async function updateProfile(userId: string, patch: TablesUpdate<'profiles'>): Promise<Profile> {
  const { data, error } = await supabase.from('profiles').update(patch).eq('id', userId).select('*').single();
  if (error) throw toAppError(error);
  return data;
}
