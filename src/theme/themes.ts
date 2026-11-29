import { palette } from './palette';

/** Category badge hues used by CategoryIconEngine (keys match categories.color in SQL). */
export const categoryHues = [
  'amber',
  'emerald',
  'blue',
  'coral',
  'purple',
  'indigo',
  'green',
  'sky',
  'pink',
  'violet',
  'cyan',
  'teal',
  'slate',
] as const;

export type CategoryHue = (typeof categoryHues)[number];

export interface BadgeColors {
  /** Badge fill behind the icon. */
  background: string;
  /** Icon / label color. */
  foreground: string;
  /** Solid accent for chart bars and donut segments. */
  solid: string;
}

export interface ThemeColors {
  background: string;
  backgroundElevated: string;
  surface: string;
  surfaceGlass: string;
  surfaceMuted: string;
  surfacePressed: string;
  border: string;
  borderStrong: string;
  divider: string;
  overlay: string;

  textPrimary: string;
  textSecondary: string;
  textTertiary: string;
  textInverse: string;
  textOnAccent: string;

  accent: string;
  accentMuted: string;
  accentGlow: string;
  accentSecondary: string;

  credit: string;
  creditMuted: string;
  creditSurface: string;
  debit: string;
  debitMuted: string;
  debitSurface: string;

  success: string;
  warning: string;
  danger: string;
  info: string;

  tabBar: string;
  tabBarBorder: string;
  tabIconActive: string;
  tabIconInactive: string;

  inputBackground: string;
  inputBorder: string;
  inputBorderFocused: string;
  placeholder: string;

  skeleton: string;
  shadow: string;

  /** Gradient stops for the hero balance card. */
  heroGradient: readonly [string, string, string];
  /** Gradient stops for the Jarvis orb. */
  jarvisGradient: readonly [string, string];

  category: Record<CategoryHue, BadgeColors>;
}

export interface Theme {
  name: 'dark' | 'light';
  isDark: boolean;
  colors: ThemeColors;
  /** expo-blur tint for glass surfaces. */
  blurTint: 'dark' | 'light';
  statusBarStyle: 'light' | 'dark';
}

const darkCategory: Record<CategoryHue, BadgeColors> = {
  amber: { background: 'rgba(245, 158, 11, 0.16)', foreground: '#FBBF24', solid: '#F59E0B' },
  emerald: { background: 'rgba(16, 185, 129, 0.16)', foreground: '#34D399', solid: '#14B8A6' },
  blue: { background: 'rgba(59, 130, 246, 0.16)', foreground: '#60A5FA', solid: '#3B82F6' },
  coral: { background: 'rgba(251, 113, 133, 0.16)', foreground: '#FB7185', solid: '#F87171' },
  purple: { background: 'rgba(168, 85, 247, 0.16)', foreground: '#C084FC', solid: '#A855F7' },
  indigo: { background: 'rgba(99, 102, 241, 0.18)', foreground: '#818CF8', solid: '#6366F1' },
  green: { background: 'rgba(34, 197, 94, 0.16)', foreground: '#4ADE80', solid: '#22C55E' },
  sky: { background: 'rgba(14, 165, 233, 0.16)', foreground: '#38BDF8', solid: '#0EA5E9' },
  pink: { background: 'rgba(236, 72, 153, 0.16)', foreground: '#F472B6', solid: '#EC4899' },
  violet: { background: 'rgba(139, 92, 246, 0.16)', foreground: '#A78BFA', solid: '#8B5CF6' },
  cyan: { background: 'rgba(6, 182, 212, 0.16)', foreground: '#22D3EE', solid: '#06B6D4' },
  teal: { background: 'rgba(20, 184, 166, 0.16)', foreground: '#2DD4BF', solid: '#14B8A6' },
  slate: { background: 'rgba(148, 163, 184, 0.14)', foreground: '#94A3B8', solid: '#64748B' },
};

const lightCategory: Record<CategoryHue, BadgeColors> = {
  amber: { background: '#FEF3C7', foreground: '#B45309', solid: '#F59E0B' },
  emerald: { background: '#D1FAE5', foreground: '#047857', solid: '#14B8A6' },
  blue: { background: '#DBEAFE', foreground: '#1D4ED8', solid: '#3B82F6' },
  coral: { background: '#FFE4E6', foreground: '#BE123C', solid: '#F87171' },
  purple: { background: '#F3E8FF', foreground: '#7E22CE', solid: '#A855F7' },
  indigo: { background: '#E0E7FF', foreground: '#4338CA', solid: '#6366F1' },
  green: { background: '#DCFCE7', foreground: '#15803D', solid: '#22C55E' },
  sky: { background: '#E0F2FE', foreground: '#0369A1', solid: '#0EA5E9' },
  pink: { background: '#FCE7F3', foreground: '#BE185D', solid: '#EC4899' },
  violet: { background: '#EDE9FE', foreground: '#6D28D9', solid: '#8B5CF6' },
  cyan: { background: '#CFFAFE', foreground: '#0E7490', solid: '#06B6D4' },
  teal: { background: '#CCFBF1', foreground: '#0F766E', solid: '#14B8A6' },
  slate: { background: '#F1F5F9', foreground: '#475569', solid: '#64748B' },
};

export const darkTheme: Theme = {
  name: 'dark',
  isDark: true,
  blurTint: 'dark',
  statusBarStyle: 'light',
  colors: {
    background: palette.obsidian900,
    backgroundElevated: palette.obsidian850,
    surface: palette.obsidian800,
    surfaceGlass: 'rgba(19, 26, 42, 0.72)',
    surfaceMuted: palette.obsidian700,
    surfacePressed: palette.obsidian600,
    border: 'rgba(148, 163, 184, 0.12)',
    borderStrong: 'rgba(148, 163, 184, 0.24)',
    divider: 'rgba(148, 163, 184, 0.08)',
    overlay: 'rgba(3, 6, 12, 0.72)',

    textPrimary: '#F1F5F9',
    textSecondary: palette.slate400,
    textTertiary: palette.slate500,
    textInverse: palette.obsidian900,
    textOnAccent: palette.white,

    accent: palette.violet500,
    accentMuted: 'rgba(139, 92, 246, 0.18)',
    accentGlow: 'rgba(139, 92, 246, 0.55)',
    accentSecondary: palette.cyan400,

    credit: palette.emerald500,
    creditMuted: palette.emerald400,
    creditSurface: 'rgba(16, 185, 129, 0.12)',
    debit: palette.rose500,
    debitMuted: palette.rose400,
    debitSurface: 'rgba(244, 63, 94, 0.12)',

    success: palette.emerald500,
    warning: palette.amber500,
    danger: palette.rose500,
    info: palette.sky500,

    tabBar: 'rgba(11, 15, 25, 0.86)',
    tabBarBorder: 'rgba(148, 163, 184, 0.10)',
    tabIconActive: '#F1F5F9',
    tabIconInactive: palette.slate500,

    inputBackground: palette.obsidian850,
    inputBorder: 'rgba(148, 163, 184, 0.16)',
    inputBorderFocused: palette.violet500,
    placeholder: palette.slate500,

    skeleton: palette.obsidian700,
    shadow: palette.black,

    heroGradient: ['#1E1B4B', '#131A2A', '#0B0F19'],
    jarvisGradient: [palette.violet500, palette.cyan400],

    category: darkCategory,
  },
};

export const lightTheme: Theme = {
  name: 'light',
  isDark: false,
  blurTint: 'light',
  statusBarStyle: 'dark',
  colors: {
    background: palette.slate50,
    backgroundElevated: palette.white,
    surface: palette.white,
    surfaceGlass: 'rgba(255, 255, 255, 0.78)',
    surfaceMuted: palette.slate100,
    surfacePressed: palette.slate200,
    border: palette.slate200,
    borderStrong: palette.slate300,
    divider: palette.slate100,
    overlay: 'rgba(15, 23, 42, 0.45)',

    textPrimary: palette.slate900,
    textSecondary: palette.slate500,
    textTertiary: palette.slate400,
    textInverse: palette.white,
    textOnAccent: palette.white,

    accent: palette.violet600,
    accentMuted: '#EDE9FE',
    accentGlow: 'rgba(124, 58, 237, 0.35)',
    accentSecondary: palette.cyan500,

    credit: palette.emerald600,
    creditMuted: palette.emerald500,
    creditSurface: '#ECFDF5',
    debit: palette.rose600,
    debitMuted: palette.rose500,
    debitSurface: '#FFF1F2',

    success: palette.emerald600,
    warning: palette.amber600,
    danger: palette.rose600,
    info: palette.sky500,

    tabBar: 'rgba(255, 255, 255, 0.92)',
    tabBarBorder: palette.slate200,
    tabIconActive: palette.slate900,
    tabIconInactive: palette.slate400,

    inputBackground: palette.white,
    inputBorder: palette.slate200,
    inputBorderFocused: palette.violet600,
    placeholder: palette.slate400,

    skeleton: palette.slate200,
    shadow: palette.slate900,

    heroGradient: ['#4C1D95', '#312E81', '#1E293B'],
    jarvisGradient: [palette.violet600, palette.cyan500],

    category: lightCategory,
  },
};

export const themes = { dark: darkTheme, light: lightTheme } as const;
