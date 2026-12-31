import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';

import { VOICE_AUTO_SAVE_CONFIDENCE } from '@/constants/config';
import { DEFAULT_CURRENCY } from '@/constants/currencies';
import type { JarvisLanguageCode } from '@/constants/jarvisLanguages';
import { draftFromIntent, isUndoCommand } from '@/domain/voiceDraft';
import { loggedReply, NO_AMOUNT_REPLY, NOT_HEARD_REPLY } from '@/domain/voiceReplies';
import { env } from '@/lib/env';
import { configureSupabase, currentSupabaseConfig, supabase } from '@/lib/supabase';
import { loadDeviceConfig } from '@/lib/supabaseConfig';
import { useDeviceSettingsStore } from '@/stores/deviceSettingsStore';
import { useHouseholdStore } from '@/stores/householdStore';
import { useLedgerStore } from '@/stores/ledgerStore';
import { useSessionStore } from '@/stores/sessionStore';
import type { ParsedVoiceIntent, Transaction } from '@/types/domain';

import { AppError, toAppError } from './errors';
import { parseUtterance } from './intentParser';

/**
 * Voice logging without the app's screens: used by the home-screen mic
 * overlay and the Android Auto conversation (a headless task). Works whether
 * or not the main app is running, and skips the biometric lock by design:
 * nothing here shows balances or history.
 */

export interface QuickLogContext {
  currency: string;
  household: { id: string; currency: string } | null;
  /** Family view on → new entries go to the household, like in the app. */
  share: boolean;
  language: JarvisLanguageCode;
}

function waitForSettings(): Promise<void> {
  if (useDeviceSettingsStore.getState().hydrated) return Promise.resolve();
  return new Promise((resolve) => {
    const stop = useDeviceSettingsStore.subscribe((s) => {
      if (s.hydrated) {
        stop();
        resolve();
      }
    });
    // Never hang a headless task on storage.
    setTimeout(() => {
      stop();
      resolve();
    }, 3000);
  });
}

/** Connect to Supabase, restore the signed-in session and load what saving needs. */
export async function prepareQuickLog(): Promise<QuickLogContext> {
  if (!currentSupabaseConfig()) {
    const saved = await loadDeviceConfig();
    if (!saved) throw new AppError('not_configured', `Open ${env.appName} once to connect it first.`);
    configureSupabase(saved);
  }

  const session = useSessionStore.getState();
  if (!session.user) {
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw new AppError('signed_out', `Open ${env.appName} and sign in first.`);
    session.setSession(data.session);
  }

  const profile = useSessionStore.getState().profile ?? (await useSessionStore.getState().loadProfile());
  if (!profile) throw new AppError('no_profile', `Couldn’t load your profile. Open ${env.appName} and try again.`);

  await waitForSettings();

  const households = useHouseholdStore.getState();
  if (profile.active_household_id && !households.households.some((h) => h.id === profile.active_household_id)) {
    await households.refresh().catch(() => undefined);
  }
  const active = useHouseholdStore.getState().households.find((h) => h.id === profile.active_household_id) ?? null;
  const household = active ? { id: active.id, currency: active.currency } : null;

  return {
    currency: profile.currency ?? DEFAULT_CURRENCY,
    household,
    share: useHouseholdStore.getState().viewMode === 'family' && household !== null,
    language: useDeviceSettingsStore.getState().jarvisLanguage,
  };
}

export type QuickLogOutcome =
  | { status: 'saved'; intent: ParsedVoiceIntent; tx: Transaction; reply: string; translation: string | null }
  | { status: 'confirm'; intent: ParsedVoiceIntent; translation: string | null }
  | { status: 'failed'; reply: string; translation: string | null };

/**
 * Understand a spoken command and save it. With `alwaysSave` (the car, where
 * there's no screen to confirm on) anything with an amount is saved; otherwise
 * low-confidence results come back as 'confirm'.
 */
export async function logUtterance(
  text: string,
  ctx: QuickLogContext,
  { alwaysSave = false }: { alwaysSave?: boolean } = {},
): Promise<QuickLogOutcome> {
  const result = await parseUtterance(text, { currency: ctx.currency, language: ctx.language });
  const translation = result.translation ?? null;
  if (!result.ok) {
    const reply =
      result.reason === 'translate-failed'
        ? result.message
        : result.reason === 'empty'
          ? NOT_HEARD_REPLY
          : NO_AMOUNT_REPLY;
    return { status: 'failed', reply, translation };
  }
  if (!alwaysSave && result.intent.confidence < VOICE_AUTO_SAVE_CONFIDENCE) {
    return { status: 'confirm', intent: result.intent, translation };
  }
  const tx = await saveIntent(result.intent, text, ctx);
  return { status: 'saved', intent: result.intent, tx, reply: loggedReply(result.intent, tx.currency), translation };
}

export function saveIntent(
  intent: ParsedVoiceIntent,
  transcript: string,
  ctx: QuickLogContext,
  clientRef: string = Crypto.randomUUID(),
): Promise<Transaction> {
  return useLedgerStore.getState().save(draftFromIntent(intent, transcript, ctx.share, clientRef), {
    household: ctx.household,
    currency: ctx.currency,
  });
}

export function removeEntry(id: string): Promise<unknown> {
  return useLedgerStore.getState().remove(id);
}

// --- Android Auto conversation ---------------------------------------------

const LAST_CAR_ENTRY_KEY = 'ledgerly.car.last-entry';

/** On sign-out: "undo that" must not refer to the previous account's entry. */
export async function forgetLastCarEntry(): Promise<void> {
  await AsyncStorage.removeItem(LAST_CAR_ENTRY_KEY);
}

/**
 * Handle one spoken reply from the Android Auto conversation and return what
 * Jarvis should say back. Never throws: errors become a spoken reply.
 */
export async function handleCarReply(text: string): Promise<string> {
  const said = text.trim();
  if (!said) return NOT_HEARD_REPLY;
  try {
    const ctx = await prepareQuickLog();
    if (isUndoCommand(said)) {
      const last = await AsyncStorage.getItem(LAST_CAR_ENTRY_KEY);
      if (!last) return 'There’s nothing to undo.';
      await removeEntry(last);
      await AsyncStorage.removeItem(LAST_CAR_ENTRY_KEY);
      return 'Okay, I removed it.';
    }
    const outcome = await logUtterance(said, ctx, { alwaysSave: true });
    if (outcome.status === 'failed') return outcome.reply;
    if (outcome.status === 'confirm') return NO_AMOUNT_REPLY; // not reachable with alwaysSave
    await AsyncStorage.setItem(LAST_CAR_ENTRY_KEY, outcome.tx.id);
    // A single word is easily misheard in the car ("undo" came back as "fondue" in testing).
    return `${outcome.reply} Reply “undo that” to remove it.`;
  } catch (error) {
    return toAppError(error).message;
  }
}
