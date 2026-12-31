/**
 * Hands a command heard by "Hey Jarvis" or Siri to the Jarvis screen.
 *
 * The screen is also reachable by link (ledgerly://jarvis?utterance=…), which
 * any website can open. Only a phrase handed over here, in memory, may be saved
 * without asking; one that arrived by link always waits for a tap on Save.
 *
 * Matched by a random one-time id rather than by the phrase, which navigation
 * could encode differently.
 */
let handedOver: { id: string; phrase: string } | null = null;

export function handToJarvis(id: string, phrase: string): void {
  handedOver = { id, phrase };
}

/** The phrase the app itself just handed over under this id, or null. Safe to call while rendering. */
export function handedOverPhrase(id: string | undefined): string | null {
  return id !== undefined && handedOver?.id === id ? handedOver.phrase : null;
}

/** Call once the Jarvis screen is up, so the id can't be used again. */
export function clearHandedOver(): void {
  handedOver = null;
}
