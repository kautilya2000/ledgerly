/**
 * Builds one transcript from continuous speech-recognition results.
 * Recognizers report either a growing transcript (iOS) or one segment per
 * pause (Android 13+), each first as interim text and then as a final result.
 */
export interface TranscriptState {
  /** Finalised text so far. */
  committed: string;
  /** Interim text for the segment currently being spoken. */
  interim: string;
}

export const EMPTY_TRANSCRIPT: TranscriptState = { committed: '', interim: '' };

const join = (a: string, b: string) => `${a} ${b}`.replace(/\s+/g, ' ').trim();

/** Fold one recognizer result into the running transcript. */
export function applyResult(state: TranscriptState, text: string, isFinal: boolean): TranscriptState {
  const incoming = text.trim();
  if (!incoming) return isFinal ? { ...state, interim: '' } : state;

  // Cumulative recognizers repeat everything said so far.
  const cumulative = state.committed !== '' && incoming.toLowerCase().startsWith(state.committed.toLowerCase());

  if (isFinal) {
    return { committed: cumulative ? incoming : join(state.committed, incoming), interim: '' };
  }
  return { committed: state.committed, interim: cumulative ? incoming.slice(state.committed.length).trim() : incoming };
}

export function fullTranscript(state: TranscriptState): string {
  return join(state.committed, state.interim);
}
