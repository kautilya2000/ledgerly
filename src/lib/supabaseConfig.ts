import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import { env } from './env';

/**
 * Where the app finds its Supabase project:
 *  1. values compiled in from .env (EXPO_PUBLIC_SUPABASE_URL / _ANON_KEY), or
 *  2. values entered on first launch (or via a setup link) and kept in the
 *     device keychain — so one APK can be shared with family without a rebuild.
 * Both are public by design: the anon key only works within row-level security.
 */
export interface SupabaseConfig {
  url: string;
  anonKey: string;
  source: 'build' | 'device';
}

const KEY = 'ledgerly.supabase-config';

export function buildTimeConfig(): SupabaseConfig | null {
  return env.supabaseUrl && env.supabaseAnonKey ? { url: env.supabaseUrl, anonKey: env.supabaseAnonKey, source: 'build' } : null;
}

export async function loadDeviceConfig(): Promise<SupabaseConfig | null> {
  if (Platform.OS === 'web') return null;
  try {
    const raw = await SecureStore.getItemAsync(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { url?: string; anonKey?: string };
    return parsed.url && parsed.anonKey ? { url: parsed.url, anonKey: parsed.anonKey, source: 'device' } : null;
  } catch {
    return null;
  }
}

export async function saveDeviceConfig(config: { url: string; anonKey: string }): Promise<void> {
  await SecureStore.setItemAsync(KEY, JSON.stringify({ url: config.url, anonKey: config.anonKey }));
}

export async function clearDeviceConfig(): Promise<void> {
  await SecureStore.deleteItemAsync(KEY).catch(() => undefined);
}

/** "abcd.supabase.co", "https://abcd.supabase.co/", "abcd" → "https://abcd.supabase.co" */
export function normalizeSupabaseUrl(input: string): string | null {
  const trimmed = input.trim().replace(/\/+$/, '');
  if (!trimmed) return null;
  if (/^[a-z0-9]{15,30}$/i.test(trimmed)) return `https://${trimmed.toLowerCase()}.supabase.co`;
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const u = new URL(withScheme);
    if (!u.hostname.includes('.')) return null;
    // Always encrypted: passwords and entries travel over this connection.
    return `https://${u.host}`;
  } catch {
    return null;
  }
}

/** Anon/publishable keys: legacy JWTs ("eyJ…") or new "sb_publishable_…" keys. */
export function looksLikeAnonKey(key: string): boolean {
  const k = key.trim();
  if (/^sb_secret_/i.test(k)) return false;
  return /^eyJ[\w-]+\.[\w-]+\.[\w-]+$/.test(k) || /^sb_publishable_[\w-]{10,}$/.test(k);
}

/** Refuse service-role keys: they bypass all security and must never be in an app. */
export function isServiceRoleKey(key: string): boolean {
  const k = key.trim();
  if (/^sb_secret_/i.test(k)) return true;
  const payload = k.split('.')[1];
  if (!payload) return false;
  try {
    const json = JSON.parse(globalThis.atob(payload.replace(/-/g, '+').replace(/_/g, '/'))) as { role?: string };
    return json.role === 'service_role';
  } catch {
    return false;
  }
}

/** Check the URL and key actually reach a Supabase project before saving them. */
export async function verifySupabaseConfig(url: string, anonKey: string): Promise<{ ok: true } | { ok: false; message: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: anonKey }, signal: controller.signal });
    if (res.ok) return { ok: true };
    if (res.status === 401 || res.status === 403) return { ok: false, message: 'The project was found, but that key was rejected. Copy the anon / publishable key again.' };
    return { ok: false, message: `The server answered with an error (${res.status}). Check the Project URL.` };
  } catch {
    return { ok: false, message: 'Couldn’t reach that URL. Check the Project URL and your internet connection.' };
  } finally {
    clearTimeout(timer);
  }
}

/** ledgerly://setup?url=…&key=… — lets family configure the app with one tap. */
export function setupLink(config: { url: string; anonKey: string }): string {
  return `ledgerly://setup?url=${encodeURIComponent(config.url)}&key=${encodeURIComponent(config.anonKey)}`;
}

export function parseSetupLink(link: string): { url: string; anonKey: string } | null {
  try {
    const u = new URL(link);
    if (!/setup$/.test(`${u.host}${u.pathname}`)) return null;
    const url = normalizeSupabaseUrl(u.searchParams.get('url') ?? '');
    const anonKey = u.searchParams.get('key')?.trim() ?? '';
    return url && looksLikeAnonKey(anonKey) && !isServiceRoleKey(anonKey) ? { url, anonKey } : null;
  } catch {
    return null;
  }
}
