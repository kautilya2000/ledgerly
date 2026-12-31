import * as Crypto from 'expo-crypto';
import { router, usePathname } from 'expo-router';
import { useSpeechRecognitionEvent } from 'expo-speech-recognition';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { handToJarvis } from '@/domain/spokenCommand';
import { findWakePhrase } from '@/domain/voiceParser';
import {
  abortRecognition,
  claimRecognizer,
  ensureSpeechPermissions,
  isSpeechRecognitionAvailable,
  ownsRecognizer,
  releaseRecognizer,
  startRecognition,
} from '@/services/speech';
import { getJarvisLanguage } from '@/constants/jarvisLanguages';
import { useDeviceSettingsStore } from '@/stores/deviceSettingsStore';
import { toast } from '@/stores/toastStore';

const OWNER = 'wake-word';
/** Only listen on the main tabs — never over forms, sheets or Jarvis itself. */
const LISTEN_ON = new Set(['/', '/analytics', '/reports', '/profile']);
/** After "Hey Jarvis …", wait this long for the rest of the sentence. */
const COMMAND_SETTLE_MS = 1400;

/**
 * Hands-free mode: while the app is open on a main tab, keep the device's
 * speech recognizer running and open Jarvis when it hears "Hey Jarvis".
 * If the whole command was said in one breath ("Hey Jarvis, $5 coffee"),
 * Jarvis receives it directly; otherwise Jarvis starts listening.
 *
 * Apps can't listen in the background on iOS or Android — Siri/Assistant
 * shortcuts cover the outside-the-app case.
 */
export function useWakeWord(): { listening: boolean } {
  const enabled = useDeviceSettingsStore((s) => s.wakeWordEnabled);
  const setEnabled = useDeviceSettingsStore((s) => s.setWakeWordEnabled);
  const appLocked = useDeviceSettingsStore((s) => s.appLocked);
  const pathname = usePathname();
  const [appActive, setAppActive] = useState(AppState.currentState === 'active');
  const [listening, setListening] = useState(false);
  const shouldListen = enabled && appActive && !appLocked && LISTEN_ON.has(pathname);
  const shouldListenRef = useRef(shouldListen);
  shouldListenRef.current = shouldListen;

  const restartTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingCommand = useRef<string | null>(null);
  const failures = useRef(0);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => setAppActive(state === 'active'));
    return () => sub.remove();
  }, []);

  const clearTimers = () => {
    if (restartTimer.current) clearTimeout(restartTimer.current);
    if (settleTimer.current) clearTimeout(settleTimer.current);
    restartTimer.current = null;
    settleTimer.current = null;
  };

  const begin = useCallback(async () => {
    if (!shouldListenRef.current) return;
    if (!isSpeechRecognitionAvailable() || !(await ensureSpeechPermissions())) {
      setEnabled(false);
      toast.error('Hands-free Jarvis needs microphone and speech permission.');
      return;
    }
    if (!shouldListenRef.current) return;
    claimRecognizer(OWNER);
    pendingCommand.current = null;
    try {
      startRecognition({ continuous: true, locale: getJarvisLanguage(useDeviceSettingsStore.getState().jarvisLanguage).speechLocale });
    } catch {
      releaseRecognizer(OWNER);
    }
  }, [setEnabled]);

  const scheduleRestart = useCallback(() => {
    if (!shouldListenRef.current || restartTimer.current) return;
    // Back off if the recognizer keeps failing (e.g. no network on Android).
    const delay = Math.min(400 * 2 ** failures.current, 8000);
    restartTimer.current = setTimeout(() => {
      restartTimer.current = null;
      void begin();
    }, delay);
  }, [begin]);

  const trigger = useCallback((command: string) => {
    clearTimers();
    pendingCommand.current = null;
    abortRecognition();
    releaseRecognizer(OWNER);
    setListening(false);
    const utterance = command.trim();
    if (!utterance) return router.push('/jarvis');
    const handoverId = Crypto.randomUUID();
    handToJarvis(handoverId, utterance);
    router.push({ pathname: '/jarvis', params: { utterance, handoverId } });
  }, []);

  useEffect(() => {
    if (shouldListen) {
      failures.current = 0;
      void begin();
    } else {
      clearTimers();
      if (ownsRecognizer(OWNER)) abortRecognition();
      releaseRecognizer(OWNER);
      setListening(false);
    }
    return clearTimers;
  }, [shouldListen, begin]);

  useSpeechRecognitionEvent('start', () => {
    if (ownsRecognizer(OWNER)) setListening(true);
  });

  useSpeechRecognitionEvent('result', (event) => {
    if (!ownsRecognizer(OWNER)) return;
    failures.current = 0;
    const text = event.results[0]?.transcript ?? '';
    const at = findWakePhrase(text);
    if (at < 0) return;
    const command = text.slice(at);
    pendingCommand.current = command;
    // Final result, or a command that already has an amount → go now; else wait for the rest.
    if (event.isFinal || /\d/.test(command)) {
      if (settleTimer.current) clearTimeout(settleTimer.current);
      settleTimer.current = setTimeout(() => trigger(pendingCommand.current ?? ''), event.isFinal ? 0 : COMMAND_SETTLE_MS);
      return;
    }
    if (settleTimer.current) clearTimeout(settleTimer.current);
    settleTimer.current = setTimeout(() => trigger(pendingCommand.current ?? ''), COMMAND_SETTLE_MS);
  });

  useSpeechRecognitionEvent('error', (event) => {
    if (!ownsRecognizer(OWNER)) return;
    if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
      setEnabled(false);
      toast.error('Hands-free Jarvis was turned off: speech permission is unavailable.');
      return;
    }
    // Silence is normal while waiting for the wake word.
    if (event.error !== 'no-speech' && event.error !== 'speech-timeout' && event.error !== 'aborted') failures.current += 1;
  });

  useSpeechRecognitionEvent('end', () => {
    if (!ownsRecognizer(OWNER)) return;
    setListening(false);
    // A wake phrase was heard but the session ended before it settled.
    if (pendingCommand.current !== null) {
      trigger(pendingCommand.current);
      return;
    }
    // Recognizers end after silence or ~1 minute; keep the loop going.
    scheduleRestart();
  });

  return { listening };
}
