import { parseVoiceCommand } from './voiceParser';

interface DescribableEntry {
  type: 'debit' | 'credit';
  merchant: string | null;
  source: string | null;
  notes: string | null;
  voice_transcript?: string | null;
  created_via?: string | null;
}

export interface EntryDescription {
  /** What the entry was for ("Hy-Vee", "Coffee Mug"), or null when nothing was said. */
  counterparty: string | null;
  notes: string | null;
}

const cache = new Map<string, EntryDescription>();

/**
 * The entry's description for display. Voice entries saved before Jarvis kept
 * "for …" as the description ("$12 for coffee mug" became "Other Expense")
 * still have what was said, so it's recovered from the transcript. Nothing is
 * written back: this only changes how the entry is shown.
 */
export function describeEntry(tx: DescribableEntry): EntryDescription {
  const counterparty = tx.type === 'debit' ? tx.merchant : tx.source;
  if (counterparty || tx.created_via !== 'voice' || !tx.voice_transcript) {
    return { counterparty: counterparty || null, notes: tx.notes };
  }
  const key = `${tx.type}:${tx.voice_transcript}`;
  let found = cache.get(key);
  if (!found) {
    const parsed = parseVoiceCommand(tx.voice_transcript);
    const recovered: EntryDescription =
      parsed.ok && parsed.intent.type === tx.type
        ? { counterparty: parsed.intent.merchant, notes: parsed.intent.notes ?? null }
        : { counterparty: null, notes: null };
    if (cache.size > 500) cache.clear();
    cache.set(key, recovered);
    found = recovered;
  }
  return { counterparty: found.counterparty, notes: tx.notes ?? found.notes };
}
