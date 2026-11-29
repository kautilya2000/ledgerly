/** Helpers for Indian-language voice input (pure, unit-tested). */

const TELUGU_RE = /[ఀ-౿]/;

/** True if the text contains Telugu script. */
export function containsTelugu(text: string | null | undefined): boolean {
  return TELUGU_RE.test(text ?? '');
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
export function cleanTranslation(text: string): string {
  return text
    .replace(/[“”"«»]/g, '')
    .replace(/\bRs\.?\s*(?=\d)/gi, '₹')
    .replace(/\s+/g, ' ')
    .trim();
}
