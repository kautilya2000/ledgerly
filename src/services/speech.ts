import { ExpoSpeechRecognitionModule } from 'expo-speech-recognition';
import * as Speech from 'expo-speech';
import { Platform } from 'react-native';

import { KNOWN_MERCHANTS } from '@/domain/merchants';

/**
 * The device has one speech recognizer, but two features want it: the Jarvis
 * modal and the hands-free wake-word listener. Recognition events are
 * broadcast to every listener, so each consumer claims ownership and ignores
 * events while it isn't the owner.
 */
let owner: string | null = null;

export function claimRecognizer(id: string): void {
  if (owner && owner !== id) ExpoSpeechRecognitionModule.abort();
  owner = id;
}

export function releaseRecognizer(id: string): void {
  if (owner === id) owner = null;
}

export function ownsRecognizer(id: string): boolean {
  return owner === id;
}

export function deviceLocale(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().locale || 'en-US';
  } catch {
    return 'en-US';
  }
}

export function isSpeechRecognitionAvailable(): boolean {
  try {
    return ExpoSpeechRecognitionModule.isRecognitionAvailable();
  } catch {
    return false;
  }
}

export async function ensureSpeechPermissions(): Promise<boolean> {
  const current = await ExpoSpeechRecognitionModule.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  const next = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
  return next.granted;
}

/** Words the recognizer should favour: the wake word, money terms and merchant names. */
const CONTEXTUAL_STRINGS = [
  'Jarvis',
  'Hey Jarvis',
  'expense',
  'salary credited',
  'debit',
  'UPI',
  ...KNOWN_MERCHANTS.slice(0, 60).map((m) => m.name),
];

/**
 * Android only supports continuous recognition on Android 13+ (API 33).
 * Older versions use single-utterance mode with long silence timeouts.
 */
export function supportsContinuousRecognition(): boolean {
  return Platform.OS !== 'android' || (typeof Platform.Version === 'number' && Platform.Version >= 33);
}

export function startRecognition({ continuous, locale }: { continuous: boolean; locale?: string | null }): void {
  const lang = locale ?? deviceLocale();
  // iOS can transcribe fully on-device (free, private, offline) for its own language.
  // Android's on-device models are an optional download, so use the default service there.
  const onDevice = Platform.OS === 'ios' && !locale && safeSupportsOnDevice();
  const useContinuous = continuous && supportsContinuousRecognition();
  ExpoSpeechRecognitionModule.start({
    lang,
    interimResults: true,
    continuous: useContinuous,
    addsPunctuation: true,
    requiresOnDeviceRecognition: onDevice,
    contextualStrings: CONTEXTUAL_STRINGS,
    volumeChangeEventOptions: { enabled: true, intervalMillis: 80 },
    iosTaskHint: 'dictation',
    // Let people pause mid-sentence ("fifty dollars… at Costco… for groceries").
    androidIntentOptions: {
      EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS: 3500,
      EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS: 3500,
      EXTRA_SPEECH_INPUT_MINIMUM_LENGTH_MILLIS: 4000,
    },
  });
}

function safeSupportsOnDevice(): boolean {
  try {
    return ExpoSpeechRecognitionModule.supportsOnDeviceRecognition();
  } catch {
    return false;
  }
}

export function stopRecognition(): void {
  ExpoSpeechRecognitionModule.stop();
}

export function abortRecognition(): void {
  ExpoSpeechRecognitionModule.abort();
}

/** Jarvis's spoken replies (on-device text-to-speech, free). */
export function say(text: string): void {
  Speech.stop().catch(() => undefined);
  // Replies are in English (the parsed entry is English), whatever language was spoken.
  const locale = deviceLocale();
  Speech.speak(text, { language: locale.startsWith('en') ? locale : 'en-US', rate: Platform.OS === 'ios' ? 0.52 : 1.0, pitch: 1.0 });
}

export function stopSpeaking(): void {
  Speech.stop().catch(() => undefined);
}
