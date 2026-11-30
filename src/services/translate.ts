import AsyncStorage from '@react-native-async-storage/async-storage';
import TranslateText, { TranslateLanguage } from '@react-native-ml-kit/translate-text';
import { Platform } from 'react-native';

import { cleanTranslation, normalizeIndicDigits } from '@/domain/indic';

import { AppError } from './errors';

/**
 * On-device translation with Google ML Kit (free, works offline once the
 * ~30 MB language model has been downloaded on first use).
 */

/** First use downloads the ~30 MB model; slow connections need time. */
const FIRST_USE_TIMEOUT_MS = 180000;
const READY_TIMEOUT_MS = 20000;
const readyKey = (lang: string) => `ledgerly.translate-ready.${lang}`;

/** True once a translation from this language has succeeded on this device (model downloaded). */
export async function isTranslationReady(sourceLanguage: string): Promise<boolean> {
  return (await AsyncStorage.getItem(readyKey(sourceLanguage)).catch(() => null)) === '1';
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error('timeout')), ms)),
  ]);
}

export async function translateToEnglish(text: string, sourceLanguage: string): Promise<string> {
  if (Platform.OS === 'web') throw new AppError('translate_unavailable', 'Translation isn’t available on the web.');
  try {
    const result = await withTimeout(
      TranslateText.translate({
        text: normalizeIndicDigits(text),
        sourceLanguage: sourceLanguage as TranslateLanguage,
        targetLanguage: TranslateLanguage.ENGLISH,
        downloadModelIfNeeded: true,
      }) as Promise<unknown>,
      (await isTranslationReady(sourceLanguage)) ? READY_TIMEOUT_MS : FIRST_USE_TIMEOUT_MS,
    );
    const translated = typeof result === 'string' ? result : '';
    if (!translated.trim()) throw new Error('empty translation');
    await AsyncStorage.setItem(readyKey(sourceLanguage), '1').catch(() => undefined);
    return cleanTranslation(translated);
  } catch (error) {
    throw new AppError(
      'translate_failed',
      'Couldn’t translate that yet. The language pack (about 30 MB) downloads once: stay connected for a minute, then try again. It may still be finishing in the background.',
      { cause: error },
    );
  }
}

const WARM_UP_TEXT: Record<string, string> = { te: 'నమస్కారం', hi: 'नमस्ते' };

/** Download the language model ahead of time (e.g. when Telugu is picked in Profile). */
export async function prepareTranslation(sourceLanguage: string): Promise<boolean> {
  try {
    await translateToEnglish(WARM_UP_TEXT[sourceLanguage] ?? 'नमस्ते', sourceLanguage);
    return true;
  } catch {
    return false;
  }
}
