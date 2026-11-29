import 'react-native-url-polyfill/auto';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

import type { Database } from '@/types/database';

import { env } from './env';
import { secureStorage } from './secureStorage';
import { buildTimeConfig, type SupabaseConfig } from './supabaseConfig';

function makeClient(url: string, anonKey: string, configured: boolean): SupabaseClient<Database> {
  return createClient<Database>(url, anonKey, {
    auth: {
      storage: secureStorage,
      // The placeholder client (no project connected yet) must stay idle.
      autoRefreshToken: configured,
      persistSession: configured,
      // Native apps receive OAuth/magic-link results via deep links, not the URL bar.
      detectSessionInUrl: Platform.OS === 'web',
      flowType: 'pkce',
    },
    global: {
      headers: { 'x-client-info': `${env.appName.toLowerCase()}-mobile` },
    },
  });
}

const initial = buildTimeConfig();
let activeConfig: SupabaseConfig | null = initial;

/**
 * The app's Supabase client. It's a live binding: when the project is
 * configured at runtime (setup screen / setup link) it's replaced before any
 * screen that uses it renders. Until then it points nowhere.
 */
// eslint-disable-next-line import/no-mutable-exports
export let supabase: SupabaseClient<Database> = makeClient(
  initial?.url ?? 'http://localhost:54321',
  initial?.anonKey ?? 'not-configured',
  initial !== null,
);

export function configureSupabase(config: SupabaseConfig): void {
  if (activeConfig?.url === config.url && activeConfig.anonKey === config.anonKey) return;
  supabase = makeClient(config.url, config.anonKey, true);
  activeConfig = config;
}

export function currentSupabaseConfig(): SupabaseConfig | null {
  return activeConfig;
}

/**
 * Refresh tokens only while the app is foregrounded (Supabase's recommended
 * pattern for React Native — timers don't run reliably in the background).
 */
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (!activeConfig) return;
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}
