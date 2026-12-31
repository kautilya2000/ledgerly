import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect } from 'react';
import { create } from 'zustand';

import { BRAND_SEARCH_ENDPOINT } from '@/constants/config';
import { brandQueries, lookupKey, pickBrand, shouldLookUpBrand, type BrandCandidate } from '@/domain/brandLookup';

/**
 * Logos for brands the app doesn't know yet ("Ameren", "First Watch", "GQT
 * Movies"): the description is searched once in a company directory, and the
 * website found (or "none") is remembered on this phone, so each name is sent
 * at most once. Only the name is sent: never amounts, dates or income sources.
 */

/** Raise the version when the matching rules change, so names are looked up again. */
const STORAGE_KEY = 'ledgerly.brand-domains.v2';
/** A name with no brand is searched again after this long (brands get added to the directory). */
const MISS_TTL_MS = 14 * 24 * 60 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 6000;
const MAX_PARALLEL = 2;
const LOOKUP_DELAY_MS = 700;
const DOMAIN_RE = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/;

interface Saved {
  /** Website found, or null for "no brand by that name". */
  d: string | null;
  /** When it was looked up (ms). */
  t: number;
}

interface BrandDomainState {
  /** Lookup key → website (null: no brand). Missing: not looked up yet. */
  domains: Record<string, string | null>;
}

export const useBrandDomainStore = create<BrandDomainState>(() => ({ domains: {} }));

let saved: Record<string, Saved> | null = null;
let loading: Promise<Record<string, Saved>> | null = null;
let persistTimer: ReturnType<typeof setTimeout> | null = null;
const queue: { key: string; name: string }[] = [];
const queued = new Set<string>();
/** Names whose search failed (offline): not retried until the app restarts, however often rows remount. */
const failedThisSession = new Set<string>();
let running = 0;
/** Raised on sign-out, so a search still under way doesn't write its name back. */
let generation = 0;

function loadSaved(): Promise<Record<string, Saved>> {
  if (saved) return Promise.resolve(saved);
  loading ??= AsyncStorage.getItem(STORAGE_KEY)
    .then((raw) => (raw ? (JSON.parse(raw) as Record<string, Saved>) : {}))
    .catch(() => ({}))
    .then((value) => {
      saved = value;
      return value;
    });
  return loading;
}

/** On sign-out: the names looked up come from this account's expenses. */
export async function forgetBrandLookups(): Promise<void> {
  generation += 1;
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = null;
  saved = {};
  queue.length = 0;
  queued.clear();
  failedThisSession.clear();
  useBrandDomainStore.setState({ domains: {} });
  await AsyncStorage.removeItem(STORAGE_KEY);
}

function remember(key: string, domain: string | null) {
  if (saved) saved[key] = { d: domain, t: Date.now() };
  useBrandDomainStore.setState((s) => ({ domains: { ...s.domains, [key]: domain } }));
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    persistTimer = null;
    if (saved) AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(saved)).catch(() => undefined);
  }, 1000);
}

async function search(query: string): Promise<BrandCandidate[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(`${BRAND_SEARCH_ENDPOINT}?query=${encodeURIComponent(query)}`, {
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`brand search ${res.status}`);
    const body: unknown = await res.json();
    if (!Array.isArray(body)) return [];
    return body.flatMap((item: { name?: unknown; domain?: unknown }) =>
      typeof item?.name === 'string' && typeof item?.domain === 'string' && DOMAIN_RE.test(item.domain.toLowerCase())
        ? [{ name: item.name, domain: item.domain.toLowerCase() }]
        : [],
    );
  } finally {
    clearTimeout(timer);
  }
}

/** The brand's website, or null when no company has that name. Throws when offline (nothing is remembered then). */
async function findBrandDomain(name: string): Promise<string | null> {
  for (const query of brandQueries(name)) {
    const hit = pickBrand(await search(query), [query]);
    if (hit) return hit.domain;
  }
  return null;
}

async function pump() {
  while (running < MAX_PARALLEL && queue.length) {
    const job = queue.shift()!;
    const startedIn = generation;
    running += 1;
    void (async () => {
      try {
        const store = await loadSaved();
        const known = store[job.key];
        if (known && (known.d || Date.now() - known.t < MISS_TTL_MS)) {
          useBrandDomainStore.setState((s) => ({ domains: { ...s.domains, [job.key]: known.d } }));
        } else {
          const domain = await findBrandDomain(job.name);
          if (startedIn === generation) remember(job.key, domain);
        }
      } catch {
        // Offline or the directory is down: try again next time the app starts.
        if (startedIn === generation) failedThisSession.add(job.key);
      } finally {
        running -= 1;
        if (startedIn === generation) queued.delete(job.key);
        void pump();
      }
    })();
  }
}

/**
 * The website of the brand an expense description names, looked up online
 * when needed (null until found, or when it isn't a brand). Pass null to skip.
 */
export function useBrandDomain(name: string | null | undefined): string | null {
  const key = name && shouldLookUpBrand(name) ? lookupKey(name) : null;
  const domain = useBrandDomainStore((s) => (key ? s.domains[key] : null));
  useEffect(() => {
    if (!key || !name || domain !== undefined || queued.has(key) || failedThisSession.has(key)) return;
    // Wait until typing settles, so a name typed in the entry form isn't sent letter by letter.
    const timer = setTimeout(() => {
      if (queued.has(key)) return;
      queued.add(key);
      queue.push({ key, name });
      void pump();
    }, LOOKUP_DELAY_MS);
    return () => clearTimeout(timer);
  }, [key, name, domain]);
  return domain ?? null;
}
