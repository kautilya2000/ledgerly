import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/**
 * Keychain / Keystore-backed storage adapter for the Supabase auth session.
 *
 * SecureStore values are limited to ~2 KB, and a Supabase session (JWT +
 * refresh token + user metadata from Google) is often larger, so values are
 * split into chunks: `<key>.n` holds the chunk count and `<key>.0..n-1` the data.
 * On web, falls back to localStorage (SecureStore is native-only).
 */

const CHUNK_SIZE = 1800;
const OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
};

// SecureStore keys allow only [A-Za-z0-9._-].
function safeKey(key: string): string {
  return key.replace(/[^A-Za-z0-9._-]/g, '_');
}

async function readCount(key: string): Promise<number> {
  const raw = await SecureStore.getItemAsync(`${key}.n`, OPTIONS);
  const n = raw ? Number.parseInt(raw, 10) : 0;
  return Number.isFinite(n) && n > 0 ? n : 0;
}

async function removeChunks(key: string, from: number, to: number): Promise<void> {
  const deletions: Promise<void>[] = [];
  for (let i = from; i < to; i += 1) deletions.push(SecureStore.deleteItemAsync(`${key}.${i}`, OPTIONS));
  await Promise.all(deletions);
}

const nativeStorage = {
  async getItem(rawKey: string): Promise<string | null> {
    const key = safeKey(rawKey);
    const count = await readCount(key);
    if (count === 0) return null;
    const parts = await Promise.all(
      Array.from({ length: count }, (_, i) => SecureStore.getItemAsync(`${key}.${i}`, OPTIONS)),
    );
    // A missing chunk means a write was interrupted; treat the value as absent.
    if (parts.some((p) => p === null)) return null;
    return parts.join('');
  },

  async setItem(rawKey: string, value: string): Promise<void> {
    const key = safeKey(rawKey);
    const previous = await readCount(key);
    const chunks: string[] = [];
    for (let i = 0; i < value.length; i += CHUNK_SIZE) chunks.push(value.slice(i, i + CHUNK_SIZE));
    if (chunks.length === 0) chunks.push('');

    await Promise.all(chunks.map((chunk, i) => SecureStore.setItemAsync(`${key}.${i}`, chunk, OPTIONS)));
    await SecureStore.setItemAsync(`${key}.n`, String(chunks.length), OPTIONS);
    if (previous > chunks.length) await removeChunks(key, chunks.length, previous);
  },

  async removeItem(rawKey: string): Promise<void> {
    const key = safeKey(rawKey);
    const count = await readCount(key);
    await removeChunks(key, 0, count);
    await SecureStore.deleteItemAsync(`${key}.n`, OPTIONS);
  },
};

const webStorage = {
  async getItem(key: string): Promise<string | null> {
    return typeof localStorage === 'undefined' ? null : localStorage.getItem(key);
  },
  async setItem(key: string, value: string): Promise<void> {
    if (typeof localStorage !== 'undefined') localStorage.setItem(key, value);
  },
  async removeItem(key: string): Promise<void> {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(key);
  },
};

export const secureStorage = Platform.OS === 'web' ? webStorage : nativeStorage;
