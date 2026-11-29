import Constants from 'expo-constants';

/**
 * Runtime configuration, read from app.config.ts `extra` (which reads .env).
 * Everything here is public by design — secrets (LLM keys, service_role) live
 * only in Supabase Edge Function secrets.
 */
interface Extra {
  appName?: string;
  supabaseUrl?: string;
  supabaseAnonKey?: string;
  googleWebClientId?: string;
  googleIosClientId?: string;
  llmProvider?: string;
}

const extra = (Constants.expoConfig?.extra ?? {}) as Extra;

function optional(value: string | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

export type LlmProvider = 'gemini' | 'groq' | 'none';

function parseProvider(value: string | undefined): LlmProvider {
  return value === 'gemini' || value === 'groq' ? value : 'none';
}

export const env = {
  appName: optional(extra.appName) ?? 'Ledgerly',
  supabaseUrl: optional(extra.supabaseUrl),
  supabaseAnonKey: optional(extra.supabaseAnonKey),
  googleWebClientId: optional(extra.googleWebClientId),
  googleIosClientId: optional(extra.googleIosClientId),
  llmProvider: parseProvider(extra.llmProvider),
} as const;

/** Names of required settings that are missing, for a friendly setup screen. */
export function missingRequiredEnv(): string[] {
  const missing: string[] = [];
  if (!env.supabaseUrl) missing.push('EXPO_PUBLIC_SUPABASE_URL');
  if (!env.supabaseAnonKey) missing.push('EXPO_PUBLIC_SUPABASE_ANON_KEY');
  return missing;
}

export const isGoogleSignInConfigured = Boolean(env.googleWebClientId);
