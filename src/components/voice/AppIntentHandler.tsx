import * as AppIntents from 'expo-app-intents';
import * as Crypto from 'expo-crypto';
import { router } from 'expo-router';
import { useRef } from 'react';

import { handToJarvis } from '@/domain/spokenCommand';

/** Requests older than this are discarded instead of popping Jarvis open unexpectedly. */
const STALE_AFTER_MS = 30 * 60 * 1000;

/**
 * Receives Siri / Shortcuts invocations (see app-intents/LedgerIntents.swift)
 * and routes them into the Jarvis sheet. Mounted once, inside the signed-in
 * layout, so auth and navigation are ready before anything is processed.
 *
 * Delivery is at-least-once: Jarvis saves with the invocation id as the
 * transaction's client_ref (unique per user), and removes the invocation from
 * the native queue once it has been handled.
 */
export function AppIntentHandler() {
  // Invocations already routed in this JS session (the hook re-sends the whole
  // pending snapshot on every new invocation).
  const routed = useRef(new Set<string>());

  AppIntents.useAppIntents(async (pending) => {
    for (const invocation of pending) {
      if (routed.current.has(invocation.id)) continue;
      try {
        if (Date.now() - invocation.createdAt > STALE_AFTER_MS) {
          await AppIntents.removePendingInvocationAsync(invocation.id);
          continue;
        }

        if (invocation.name === 'logTransaction') {
          const phrase = invocation.params.phrase;
          const kind = invocation.params.kind === 'credit' ? 'credit' : 'debit';
          if (typeof phrase !== 'string' || !phrase.trim()) {
            console.warn('Discarding logTransaction invocation without a phrase', invocation.id);
            await AppIntents.removePendingInvocationAsync(invocation.id);
            continue;
          }
          routed.current.add(invocation.id);
          // Make the type explicit for the parser ("income …" / "expense …").
          const utterance = `${kind === 'credit' ? 'income' : 'expense'} ${phrase.trim()}`;
          const handoverId = Crypto.randomUUID();
          handToJarvis(handoverId, utterance);
          router.push({ pathname: '/jarvis', params: { utterance, handoverId, invocationId: invocation.id } });
          // One Jarvis sheet at a time; the rest are handled on the next snapshot.
          return;
        }

        if (invocation.name === 'openJarvis') {
          routed.current.add(invocation.id);
          await AppIntents.removePendingInvocationAsync(invocation.id);
          router.push('/jarvis');
          return;
        }

        // An action this build doesn't know (e.g. from a newer binary's shortcut): report and discard.
        console.warn('Discarding unknown App Intent', invocation.name, invocation.id);
        await AppIntents.removePendingInvocationAsync(invocation.id);
      } catch (error) {
        console.warn('App Intent left pending', invocation.id, error);
      }
    }
  });

  return null;
}

/** Called by Jarvis once a Siri-originated request is saved or dismissed. */
export function completeAppIntent(invocationId: string | undefined): void {
  if (!invocationId) return;
  AppIntents.removePendingInvocationAsync(invocationId).catch(() => undefined);
}
