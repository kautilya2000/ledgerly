/**
 * Convert spelled-out numbers in speech transcripts to digits:
 * "fifty dollars" → "50 dollars", "four thousand five hundred" → "4500",
 * "twelve point five" → "12.5", "two lakh" → "200000".
 * Recognizers usually emit digits already; this covers the cases they don't.
 */

const UNITS: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19,
};
const TENS: Record<string, number> = {
  twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};
const SCALES: Record<string, number> = {
  hundred: 100, thousand: 1_000, grand: 1_000, k: 1_000, lakh: 100_000, lakhs: 100_000, lac: 100_000,
  million: 1_000_000, crore: 10_000_000, crores: 10_000_000,
};

const isNumberWord = (w: string) => w in UNITS || w in TENS || w in SCALES;

/** Parse a run of number words; returns null if it isn't a number. */
function wordsToNumber(words: string[]): number | null {
  let total = 0;
  let current = 0;
  let decimals = '';
  let inDecimals = false;
  let sawNumber = false;

  for (let i = 0; i < words.length; i += 1) {
    const w = words[i]!;
    if (w === 'and') continue;
    if (w === 'point') {
      inDecimals = true;
      continue;
    }
    if (/^\d+(\.\d+)?$/.test(w)) {
      // Mixed forms like "4 thousand" or "1.5 million".
      if (inDecimals) decimals += w;
      else current += Number(w);
      sawNumber = true;
      continue;
    }
    if (inDecimals) {
      if (w in UNITS) decimals += String(UNITS[w]);
      continue;
    }
    if ((w === 'a' || w === 'an') && i + 1 < words.length && words[i + 1]! in SCALES) {
      current += 1;
      continue;
    }
    if (w in UNITS) current += UNITS[w]!;
    else if (w in TENS) current += TENS[w]!;
    else if (w in SCALES) {
      const scale = SCALES[w]!;
      if (scale === 100) current = (current || 1) * 100;
      else {
        total += (current || 1) * scale;
        current = 0;
      }
    } else return null;
    sawNumber = true;
  }
  if (!sawNumber) return null;
  const whole = total + current;
  return decimals ? Number(`${whole}.${decimals}`) : whole;
}

const DIGITS_RE = /^\d+(\.\d+)?$/;

/** Replace every spelled-out number in `text` with digits. Input should be lowercase. */
export function replaceNumberWords(text: string): string {
  const words = text.split(/\s+/).filter(Boolean);
  const out: string[] = [];
  let i = 0;

  while (i < words.length) {
    const run: string[] = [];
    let j = i;
    while (j < words.length) {
      const w = words[j]!;
      const next = words[j + 1];
      const joins =
        isNumberWord(w) ||
        DIGITS_RE.test(w) ||
        (w === 'and' && run.length > 0 && next !== undefined && isNumberWord(next)) ||
        (w === 'point' && run.length > 0 && next !== undefined && (isNumberWord(next) || DIGITS_RE.test(next))) ||
        ((w === 'a' || w === 'an') && run.length === 0 && next !== undefined && next in SCALES);
      // "k" only counts right after a number ("5 k"), never as a word on its own.
      if (!joins || (w === 'k' && run.length === 0)) break;
      run.push(w);
      j += 1;
    }

    if (run.length === 0) {
      out.push(words[i]!);
      i += 1;
      continue;
    }
    const value = wordsToNumber(run);
    out.push(value === null ? run.join(' ') : String(value));
    i = j;
  }
  return out.join(' ');
}
