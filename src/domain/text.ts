/** Lowercase, unify apostrophes, drop punctuation (keeping ' & . -), collapse spaces. */
export function normalizeText(input: string | null | undefined): string {
  return (input ?? '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[‘’ʼ`´]/g, "'")
    .replace(/[^a-z0-9'&.\- ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Whole-word/phrase matcher. "gas" matches "gas station" but not "vegas";
 * "sam's club" also matches "sams club".
 */
export function keywordRegex(keywords: readonly string[]): RegExp {
  const alternatives = keywords
    .map((k) => normalizeText(k))
    .sort((a, b) => b.length - a.length)
    .map((k) => escape(k).replace(/'/g, "'?").replace(/ /g, '\\s*'));
  return new RegExp(`(?:^|[^a-z0-9])(?:${alternatives.join('|')})(?=$|[^a-z0-9])`);
}

/** Title-case a merchant typed in lowercase ("sam's club" → "Sam's Club"). Leaves mixed case alone. */
export function titleCase(input: string): string {
  const trimmed = input.trim().replace(/\s+/g, ' ');
  if (trimmed !== trimmed.toLowerCase()) return trimmed;
  return trimmed.replace(/(^|[\s\-/&])([a-z])/g, (_, sep: string, ch: string) => sep + ch.toUpperCase());
}
