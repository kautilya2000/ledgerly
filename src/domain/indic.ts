/** Helpers for Indian-language voice input (pure, unit-tested). */

const TELUGU_RE = /[ఀ-౿]/;
const DEVANAGARI_RE = /[ऀ-ॿ]/;

/** True if the text contains Telugu script. */
export function containsTelugu(text: string | null | undefined): boolean {
  return TELUGU_RE.test(text ?? '');
}

/**
 * The ML Kit source language for the Indian script in the text ('te' Telugu,
 * 'hi' Hindi / Devanagari), or null for plain English. Going by the script
 * rather than the chosen setting means a Hindi phrase still translates while
 * Jarvis is set to Telugu, and vice versa.
 */
export function detectIndicLanguage(text: string | null | undefined): 'te' | 'hi' | null {
  const t = text ?? '';
  const te = (t.match(/[ఀ-౿]/g) ?? []).length;
  const hi = (t.match(/[ऀ-ॿ]/g) ?? []).length;
  if (!te && !hi) return null;
  return te >= hi ? 'te' : 'hi';
}

export function containsIndicScript(text: string | null | undefined): boolean {
  return TELUGU_RE.test(text ?? '') || DEVANAGARI_RE.test(text ?? '');
}

/** Telugu (౦-౯) and Devanagari (०-९) digits → ASCII digits, so amounts survive translation. */
export function normalizeIndicDigits(text: string): string {
  return text
    .replace(/[౦-౯]/g, (d) => String(d.charCodeAt(0) - 0x0c66))
    .replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966));
}

/**
 * Tidy machine-translated commands before parsing: strip quotes and stray
 * punctuation, and turn "Rs" / "rupees" variants into a form the parser knows.
 */
/** Words ML Kit tends to get wrong when translating spending phrases. */
const TRANSLATION_FIXES: ReadonlyArray<[RegExp, string]> = [
  [/\bpatrol\b/gi, 'petrol'],
  [/\bpetroleum\b/gi, 'petrol'],
];

export function cleanTranslation(text: string): string {
  let out = text
    .replace(/[“”"«»]/g, '')
    .replace(/\bRs\.?\s*(?=\d)/gi, '₹')
    .replace(/\s+/g, ' ')
    .trim();
  for (const [re, fix] of TRANSLATION_FIXES) out = out.replace(re, fix);
  // Telugu "X-లో Y-కి" often comes back as "in Y in X": make it "for Y at X".
  out = out.replace(/\bin ([a-z][a-z ]{1,30}?) (?:in|at) ([A-Z][\w'&. ]+)$/u, 'for $1 at $2');
  // Hindi "X में Y के लिए" often comes back as "for Y in X": the merchant goes after "at".
  out = out.replace(/\bfor ([a-z][a-z ]{1,30}?) in ([A-Z][\w'&. ]+)$/u, 'for $1 at $2');
  return out;
}
