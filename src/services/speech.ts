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

export function startRecognition({ continuous }: { continuous: boolean }): void {
  // iOS can transcribe fully on-device (free, private, offline) on most devices.
  // Android's on-device models are an optional download, so use the default service there.
  const onDevice = Platform.OS === 'ios' && safeSupportsOnDevice();
  ExpoSpeechRecognitionModule.start({
    lang: deviceLocale(),
    interimResults: true,
    continuous,
    addsPunctuation: true,
    requiresOnDeviceRecognition: onDevice,
    contextualStrings: CONTEXTUAL_STRINGS,
    volumeChangeEventOptions: { enabled: true, intervalMillis: 80 },
    iosTaskHint: 'dictation',
    androidIntentOptions: { EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS: continuous ? 4000 : 1500 },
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
  Speech.speak(text, { language: deviceLocale(), rate: Platform.OS === 'ios' ? 0.52 : 1.0, pitch: 1.0 });
}

export function stopSpeaking(): void {
  Speech.stop().catch(() => undefined);
}
