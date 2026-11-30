import { supabase } from '@/lib/supabase';
import type { TablesUpdate } from '@/types/database';
import type { Profile } from '@/types/domain';

import { AppError, toAppError } from './errors';

export async function fetchProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
  if (error) throw toAppError(error);
  return data;
}

const UPDATE_TIMEOUT_MS = 20000;

export async function updateProfile(userId: string, patch: TablesUpdate<'profiles'>): Promise<Profile> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPDATE_TIMEOUT_MS);
  try {
    const { data, error } = await supabase
      .from('profiles')
      .update(patch)
      .eq('id', userId)
      .select('*')
      .abortSignal(controller.signal)
      .single();
    if (error) {
      if (controller.signal.aborted) {
        throw new AppError('timeout', 'Saving took too long. Check your connection and try again.');
      }
      throw toAppError(error);
    }
    return data;
  } finally {
    clearTimeout(timer);
  }
}
