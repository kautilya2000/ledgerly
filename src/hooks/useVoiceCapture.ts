import { useSpeechRecognitionEvent } from 'expo-speech-recognition';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useSharedValue } from 'react-native-reanimated';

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

/**
 * One-shot voice capture for the Jarvis modal: live interim transcript, a
 * smoothed 0–1 mic level for the waveform, and the final transcript.
 */
export function useVoiceCapture(onFinal: (transcript: string) => void) {
  const id = useId();
  const [status, setStatus] = useState<CaptureStatus>('idle');
  const [transcript, setTranscript] = useState('');
  const [error, setError] = useState<CaptureError | null>(null);
  const level = useSharedValue(0);
  const finalRef = useRef('');
  const deliveredRef = useRef(false);
  // Events from a previous (aborted) session can arrive after we claim the
  // recognizer; only trust events once our own 'start' has fired.
  const startedRef = useRef(false);
  const onFinalRef = useRef(onFinal);
  onFinalRef.current = onFinal;

  const deliver = useCallback(() => {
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
  }, []);

  const start = useCallback(async () => {
    setError(null);
    setTranscript('');
    finalRef.current = '';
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
      startRecognition({ continuous: false });
    } catch (e) {
      releaseRecognizer(id);
      setStatus('error');
      setError({ code: 'unknown', message: e instanceof Error ? e.message : 'Couldn’t start listening.' });
    }
  }, [id]);

  /** Stop listening and use what was heard so far. */
  const finish = useCallback(() => {
    if (ownsRecognizer(id)) stopRecognition();
  }, [id]);

  const cancel = useCallback(() => {
    if (ownsRecognizer(id)) abortRecognition();
    releaseRecognizer(id);
    deliveredRef.current = true;
    setStatus('idle');
  }, [id]);

  useEffect(
    () => () => {
      if (ownsRecognizer(id)) abortRecognition();
      releaseRecognizer(id);
    },
    [id],
  );

  useSpeechRecognitionEvent('start', () => {
    if (!ownsRecognizer(id)) return;
    startedRef.current = true;
    setStatus('listening');
  });

  useSpeechRecognitionEvent('result', (event) => {
    if (!ownsRecognizer(id) || !startedRef.current) return;
    const text = event.results[0]?.transcript ?? '';
    setTranscript(text);
    finalRef.current = text;
    if (event.isFinal) {
      stopRecognition();
    }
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
