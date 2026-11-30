import { categorySlugFromLabel } from '@/domain/categoryEngine';
import { resolveMerchant } from '@/domain/merchants';
import type { ParsedVoiceIntent, TransactionDraft } from '@/types/domain';

/** Turn a parsed voice command into a ledger draft (shared by Jarvis, the home-screen mic and Android Auto). */
export function draftFromIntent(
  intent: ParsedVoiceIntent,
  transcript: string,
  share: boolean,
  clientRef: string,
): TransactionDraft {
  const resolved = intent.type === 'debit' ? resolveMerchant(intent.merchant) : null;
  return {
    type: intent.type,
    amount: intent.amount,
    categorySlug: categorySlugFromLabel(intent.type, intent.category),
    merchant: intent.type === 'debit' ? (resolved?.name ?? intent.merchant) : null,
    merchantDomain: resolved?.domain ?? null,
    source: intent.type === 'credit' ? intent.merchant : null,
    paymentMethod: intent.type === 'debit' ? (intent.paymentMethod ?? null) : null,
    notes: intent.notes ?? null,
    transactionDate: intent.date,
    createdVia: 'voice',
    shareWithHousehold: share,
    voiceTranscript: transcript.slice(0, 1000),
    parseConfidence: Math.round(intent.confidence * 100) / 100,
    clientRef,
  };
}

/** "undo", "cancel that", "delete it"… as a whole reply (used by the Android Auto conversation). */
export function isUndoCommand(text: string): boolean {
  return /^\s*(?:undo|cancel|remove|delete)(?:\s+(?:it|that|the last one|last))?\s*[.!]?\s*$/i.test(text);
}
