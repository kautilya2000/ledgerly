/**
 * Raw color palette. Never import these directly into components — use the
 * semantic tokens from `useTheme().colors` so dark/light mode both work.
 */
export const palette = {
  // Obsidian surfaces (dark)
  obsidian950: '#070A12',
  obsidian900: '#0B0F19', // dark background
  obsidian850: '#0F1522',
  obsidian800: '#131A2A', // dark glass card
  obsidian700: '#1B2438',
  obsidian600: '#26314A',
  obsidian500: '#36435F',

  // Slate (light surfaces + neutral text)
  slate50: '#F8FAFC', // light background
  slate100: '#F1F5F9',
  slate200: '#E2E8F0',
  slate300: '#CBD5E1',
  slate400: '#94A3B8',
  slate500: '#64748B',
  slate600: '#475569',
  slate700: '#334155',
  slate800: '#1E293B',
  slate900: '#0F172A',

  white: '#FFFFFF',
  black: '#000000',

  // Money semantics
  emerald300: '#6EE7B7',
  emerald400: '#34D399',
  emerald500: '#10B981', // salary / credit
  emerald600: '#059669',
  emerald700: '#047857',
  rose300: '#FDA4AF',
  rose400: '#FB7185',
  rose500: '#F43F5E', // debit / expense
  rose600: '#E11D48',
  rose700: '#BE123C',

  // Brand accent (Jarvis orb, focus rings, links)
  violet300: '#C4B5FD',
  violet400: '#A78BFA',
  violet500: '#8B5CF6',
  violet600: '#7C3AED',
  cyan400: '#22D3EE',
  cyan500: '#06B6D4',

  // Status
  amber400: '#FBBF24',
  amber500: '#F59E0B',
  amber600: '#D97706',
  sky500: '#0EA5E9',
} as const;

export type PaletteColor = keyof typeof palette;
