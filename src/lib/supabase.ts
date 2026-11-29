import 'react-native-url-polyfill/auto';

import { createClient, processLock, type SupabaseClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

import type { Database } from '@/types/database';

import { env } from './env';
import { secureStorage } from './secureStorage';

// When env is missing we still build a client (pointing nowhere) so imports
// don't crash; the root layout shows a setup screen via missingRequiredEnv().
const url = env.supabaseUrl ?? 'http://localhost:54321';
const anonKey = env.supabaseAnonKey ?? 'missing-anon-key';

export const supabase: SupabaseClient<Database> = createClient<Database>(url, anonKey, {
  auth: {
    storage: secureStorage,
    autoRefreshToken: true,
    persistSession: true,
    // Native apps receive OAuth/magic-link results via deep links, not the URL bar.
    detectSessionInUrl: Platform.OS === 'web',
    flowType: 'pkce',
    lock: processLock,
  },
  global: {
    headers: { 'x-client-info': `${env.appName.toLowerCase()}-mobile` },
  },
});

/**
 * Refresh tokens only while the app is foregrounded (Supabase's recommended
 * pattern for React Native — timers don't run reliably in the background).
 */
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}
