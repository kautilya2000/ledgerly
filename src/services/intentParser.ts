import * as Network from "expo-network";
import { z } from "zod";

import {
  CREDIT_CATEGORIES,
  DEBIT_CATEGORIES,
  getSystemCategory,
} from "@/constants/categories";
import { categorySlugFromLabel } from "@/domain/categoryEngine";
import { resolveMerchant } from "@/domain/merchants";
import {
  parseVoiceCommand,
  stripWakePhrase,
  type VoiceParseOutcome,
} from "@/domain/voiceParser";
import type { JarvisLanguageCode } from "@/constants/jarvisLanguages";
import { detectIndicLanguage, normalizeIndicDigits } from "@/domain/indic";
import { env } from "@/lib/env";
import { supabase } from "@/lib/supabase";
import type { ParsedVoiceIntent } from "@/types/domain";
import { toDateString } from "@/utils/date";

import { translateToEnglish } from "./translate";

const LLM_TIMEOUT_MS = 6000;

const llmIntentSchema = z.object({
  type: z.enum(["debit", "credit"]),
  amount: z.number().nonnegative(),
  merchant: z.string().nullable(),
  category: z.string(),
  date: z.string(),
  confidence: z.number().min(0).max(1),
  paymentMethod: z
    .enum([
      "debit_card",
      "credit_card",
      "cash",
      "upi",
      "bank_transfer",
      "other",
    ])
    .nullable(),
  notes: z.string().nullable(),
});

export type ParseSource = "llm" | "offline";
export type IntentParseResult =
  | (VoiceParseOutcome & {
      source: ParseSource;
      /** English translation used for offline parsing of a non-English command. */
      translation?: string | null;
    })
  | {
      ok: false;
      reason: "translate-failed";
      message: string;
      partial: Record<string, never>;
      source: ParseSource;
      translation?: null;
    };

/** Translated commands are confirmed before saving: machine translation can drift. */
const TRANSLATED_MAX_CONFIDENCE = 0.8;

// After the function is found missing or misconfigured, stop paying a round trip per command.
let llmDisabledForSession = false;

async function online(): Promise<boolean> {
  try {
    const state = await Network.getNetworkStateAsync();
    return state.isConnected !== false && state.isInternetReachable !== false;
  } catch {
    return true;
  }
}

function timeout<T>(ms: number): Promise<T> {
  return new Promise((_, reject) =>
    setTimeout(() => reject(new Error("timeout")), ms),
  );
}

async function callLlm(
  text: string,
  today: Date,
  currency: string,
): Promise<ParsedVoiceIntent | null> {
  const invocation = supabase.functions.invoke("parse-intent", {
    body: {
      text,
      today: toDateString(today),
      currency,
      categories: {
        debit: DEBIT_CATEGORIES.map((c) => c.name),
        credit: CREDIT_CATEGORIES.map((c) => c.name),
      },
    },
  });
  const { data, error } = await Promise.race([
    invocation,
    timeout<never>(LLM_TIMEOUT_MS),
  ]);
  if (error) {
    const status = (error as { context?: { status?: number } }).context?.status;
    if (status === 404 || status === 401 || status === 403)
      llmDisabledForSession = true;
    return null;
  }
  const parsed = llmIntentSchema.safeParse(
    (data as { intent?: unknown } | null)?.intent,
  );
  return parsed.success ? parsed.data : null;
}

/** Combine the LLM answer with the offline parse, keeping whichever is more trustworthy per field. */
function merge(
  llm: ParsedVoiceIntent,
  offline: VoiceParseOutcome,
  today: Date,
): VoiceParseOutcome {
  const fallback = offline.ok ? offline.intent : offline.partial;
  const todayStr = toDateString(today);

  let amount = llm.amount > 0 ? llm.amount : (fallback.amount ?? 0);
  let confidence = llm.confidence;
  // If the user said an explicit figure ("$50") and the model disagrees, trust the transcript
  // and force a confirmation instead of silently saving a hallucinated amount.
  if (
    offline.ok &&
    offline.intent.amount > 0 &&
    Math.abs(offline.intent.amount - llm.amount) > 0.009
  ) {
    amount = offline.intent.amount;
    confidence = Math.min(confidence, 0.6);
  }

  const slug = categorySlugFromLabel(llm.type, llm.category);
  const category = getSystemCategory(slug)?.name ?? llm.category;
  const merchant =
    llm.type === "debit"
      ? (resolveMerchant(llm.merchant)?.name ?? llm.merchant)
      : llm.merchant?.trim() || null;
  const date =
    /^\d{4}-\d{2}-\d{2}$/.test(llm.date) && llm.date <= todayStr
      ? llm.date
      : (fallback.date ?? todayStr);

  const intent: ParsedVoiceIntent = {
    type: llm.type,
    amount,
    merchant: merchant || (fallback.merchant ?? null),
    category,
    date,
    confidence,
    paymentMethod:
      llm.type === "debit"
        ? (llm.paymentMethod ?? fallback.paymentMethod ?? null)
        : null,
    notes: llm.notes,
  };
  return amount > 0
    ? { ok: true, intent }
    : {
        ok: false,
        reason: "no-amount",
        partial: { ...intent, amount: undefined },
      };
}

/**
 * Parse a spoken command. English: free LLM (parse-intent Edge Function) when
 * online and configured, the deterministic offline parser otherwise.
 * Other languages (Telugu, Hindi): the LLM understands them directly; without it the
 * command is translated to English on-device (ML Kit) and parsed offline.
 * Never throws.
 */
export async function parseUtterance(
  transcript: string,
  {
    today = new Date(),
    currency = "USD",
  }: {
    today?: Date;
    currency?: string;
    /** Chosen Jarvis language (the script heard decides translation). */ language?: JarvisLanguageCode;
  } = {},
): Promise<IntentParseResult> {
  const text = stripWakePhrase(normalizeIndicDigits(transcript));
  if (!text.trim())
    return { ok: false, reason: "empty", partial: {}, source: "offline" };

  // Recognizers in Telugu/Hindi mode still return English for English sentences;
  // translate only when the text is actually in an Indian script.
  const translateFrom = detectIndicLanguage(text);
  const englishGuess = translateFrom ? null : parseVoiceCommand(text, today);
  if (
    englishGuess &&
    englishGuess.ok === false &&
    englishGuess.reason === "empty"
  )
    return { ...englishGuess, source: "offline" };

  if (
    env.llmProvider !== "none" &&
    !llmDisabledForSession &&
    (await online())
  ) {
    try {
      const llm = await callLlm(text, today, currency);
      if (llm) {
        // Amount sanity check against the transcript only works for English text.
        const guard = englishGuess ?? {
          ok: false as const,
          reason: "no-amount" as const,
          partial: {},
        };
        return { ...merge(llm, guard, today), source: "llm" };
      }
    } catch {
      // Timeout or network error: fall through to the offline path.
    }
  }

  if (!translateFrom) return { ...englishGuess!, source: "offline" };

  let translation: string;
  try {
    translation = await translateToEnglish(text, translateFrom);
  } catch (error) {
    return {
      ok: false,
      reason: "translate-failed",
      message:
        error instanceof Error ? error.message : "Couldn’t translate that.",
      partial: {},
      source: "offline",
      translation: null,
    };
  }
  const parsed = parseVoiceCommand(translation, today);
  if (parsed.ok) {
    parsed.intent.confidence = Math.min(
      parsed.intent.confidence,
      TRANSLATED_MAX_CONFIDENCE,
    );
  }
  return { ...parsed, source: "offline", translation };
}
