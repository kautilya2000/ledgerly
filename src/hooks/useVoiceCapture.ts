import { useSpeechRecognitionEvent } from 'expo-speech-recognition';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useSharedValue } from 'react-native-reanimated';

import { applyResult, EMPTY_TRANSCRIPT, fullTranscript, type TranscriptState } from '@/domain/transcript';
import {
  abortRecognition,
  claimRecognizer,
  ensureSpeechPermissions,
  isSpeechRecognitionAvailable,
  ownsRecognizer,
  releaseRecognizer,
  startRecognition,
  stopRecognition,
} from '@/services/speech';

export type CaptureStatus = 'idle' | 'starting' | 'listening' | 'done' | 'error';

export interface CaptureError {
  code: string;
  message: string;
}

const FRIENDLY: Record<string, string> = {
  'not-allowed': 'Microphone or speech permission is off. Enable it in Settings to talk to Jarvis.',
  'service-not-allowed': 'Speech recognition isn’t available on this device.',
  'language-not-supported': 'Your language isn’t supported by the speech recognizer.',
  'audio-capture': 'The microphone couldn’t be used. Is another app recording?',
  network: 'Speech recognition needs a connection on this device. Try again online.',
  busy: 'The speech recognizer is busy. Try again in a moment.',
  interrupted: 'Listening was interrupted.',
  'no-speech': 'I didn’t hear anything.',
  'speech-timeout': 'I didn’t hear anything.',
};

/** Stop after this much quiet once something has been said. */
const SILENCE_MS = 2500;
/** Give up if nothing at all is said for this long. */
const NO_SPEECH_MS = 9000;
/** Hard cap on one command. */
const MAX_MS = 30000;

/**
 * Voice capture for the Jarvis modal: listens continuously so people can
 * pause mid-sentence, joins the phrases, and finishes after a natural pause
 * (or when "Done" is tapped). Exposes a live transcript and a smoothed 0–1
 * mic level for the waveform.
 */
export function useVoiceCapture(onFinal: (transcript: string) => void) {
  const id = useId();
  const [status, setStatus] = useState<CaptureStatus>('idle');
  const [transcript, setTranscript] = useState('');
  const [error, setError] = useState<CaptureError | null>(null);
  const level = useSharedValue(0);
  const finalRef = useRef('');
  const stateRef = useRef<TranscriptState>(EMPTY_TRANSCRIPT);
  const silenceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const maxTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const deliveredRef = useRef(false);
  // Events from a previous (aborted) session can arrive after we claim the
  // recognizer; only trust events once our own 'start' has fired.
  const startedRef = useRef(false);
  const onFinalRef = useRef(onFinal);
  onFinalRef.current = onFinal;

  const clearTimers = useCallback(() => {
    if (silenceTimer.current) clearTimeout(silenceTimer.current);
    if (maxTimer.current) clearTimeout(maxTimer.current);
    silenceTimer.current = null;
    maxTimer.current = null;
  }, []);

  /** (Re)arm the end-of-speech timer; stopping makes the recognizer emit 'end'. */
  const armSilenceTimer = useCallback(
    (ms: number) => {
      if (silenceTimer.current) clearTimeout(silenceTimer.current);
      silenceTimer.current = setTimeout(() => {
        if (ownsRecognizer(id)) stopRecognition();
      }, ms);
    },
    [id],
  );

  const deliver = useCallback(() => {
    clearTimers();
    if (deliveredRef.current) return;
    const text = finalRef.current.trim();
    deliveredRef.current = true;
    if (text) {
      setStatus('done');
      onFinalRef.current(text);
    } else {
      setStatus('error');
      setError({ code: 'no-speech', message: FRIENDLY['no-speech']! });
    }
  }, [clearTimers]);

  const start = useCallback(async ({ locale }: { locale?: string | null } = {}) => {
    clearTimers();
    setError(null);
    setTranscript('');
    finalRef.current = '';
    stateRef.current = EMPTY_TRANSCRIPT;
    deliveredRef.current = false;
    startedRef.current = false;
    if (!isSpeechRecognitionAvailable()) {
      setStatus('error');
      setError({ code: 'service-not-allowed', message: FRIENDLY['service-not-allowed']! });
      return;
    }
    setStatus('starting');
    if (!(await ensureSpeechPermissions())) {
      setStatus('error');
      setError({ code: 'not-allowed', message: FRIENDLY['not-allowed']! });
      return;
    }
    claimRecognizer(id);
    try {
      startRecognition({ continuous: true, locale });
    } catch (e) {
      releaseRecognizer(id);
      setStatus('error');
      setError({ code: 'unknown', message: e instanceof Error ? e.message : 'Couldn’t start listening.' });
    }
  }, [id, clearTimers]);

  /** Stop listening and use what was heard so far. */
  const finish = useCallback(() => {
    if (ownsRecognizer(id)) stopRecognition();
  }, [id]);

  const cancel = useCallback(() => {
    clearTimers();
    if (ownsRecognizer(id)) abortRecognition();
    releaseRecognizer(id);
    deliveredRef.current = true;
    setStatus('idle');
  }, [id, clearTimers]);

  useEffect(
    () => () => {
      clearTimers();
      if (ownsRecognizer(id)) abortRecognition();
      releaseRecognizer(id);
    },
    [id, clearTimers],
  );

  useSpeechRecognitionEvent('start', () => {
    if (!ownsRecognizer(id)) return;
    startedRef.current = true;
    setStatus('listening');
    armSilenceTimer(NO_SPEECH_MS);
    maxTimer.current = setTimeout(() => {
      if (ownsRecognizer(id)) stopRecognition();
    }, MAX_MS);
  });

  useSpeechRecognitionEvent('result', (event) => {
    if (!ownsRecognizer(id) || !startedRef.current) return;
    stateRef.current = applyResult(stateRef.current, event.results[0]?.transcript ?? '', event.isFinal);
    const text = fullTranscript(stateRef.current);
    setTranscript(text);
    finalRef.current = text;
    // Keep listening through short pauses; finish after a longer one.
    if (text) armSilenceTimer(SILENCE_MS);
  });

  useSpeechRecognitionEvent('volumechange', (event) => {
    if (!ownsRecognizer(id)) return;
    // Platform range is roughly -2…10; map to 0…1 with light smoothing.
    const normalized = Math.max(0, Math.min(1, (event.value + 2) / 12));
    level.value = level.value * 0.4 + normalized * 0.6;
  });

  useSpeechRecognitionEvent('error', (event) => {
    if (!ownsRecognizer(id) || deliveredRef.current) return;
    if (event.error === 'aborted') return;
    // Permission/availability errors can arrive before 'start'; stale ones from an old session can't be told apart, so
    // only ignore pre-start errors that are typical of an aborted session.
    if (!startedRef.current && (event.error === 'no-speech' || event.error === 'speech-timeout' || event.error === 'client')) return;
    // "no speech" after something was heard still counts as a result.
    if ((event.error === 'no-speech' || event.error === 'speech-timeout') && finalRef.current.trim()) return;
    deliveredRef.current = true;
    releaseRecognizer(id);
    setStatus('error');
    setError({ code: event.error, message: FRIENDLY[event.error] ?? event.message ?? 'Something went wrong while listening.' });
  });

  useSpeechRecognitionEvent('end', () => {
    if (!ownsRecognizer(id) || !startedRef.current) return;
    releaseRecognizer(id);
    level.value = 0;
    deliver();
  });

  return { status, transcript, error, level, start, finish, cancel };
}
