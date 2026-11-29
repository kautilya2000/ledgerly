import { Platform, type TextStyle, type ViewStyle } from 'react-native';

/** 4-pt spacing scale. */
export const spacing = {
  none: 0,
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  huge: 48,
  giant: 64,
} as const;

export const radii = {
  none: 0,
  xs: 6,
  sm: 10,
  md: 14,
  lg: 20,
  xl: 28,
  pill: 999,
} as const;

export const borderWidths = {
  hairline: Platform.select({ ios: 0.5, default: 1 }) ?? 1,
  thin: 1,
  thick: 2,
} as const;

/**
 * System font stack (SF Pro on iOS, Roboto on Android) — free, crisp and
 * already on the device, so no font download at startup.
 */
const fontFamily = Platform.select({
  ios: { regular: 'System', medium: 'System', semibold: 'System', bold: 'System', mono: 'Menlo' },
  android: {
    regular: 'sans-serif',
    medium: 'sans-serif-medium',
    semibold: 'sans-serif-medium',
    bold: 'sans-serif',
    mono: 'monospace',
  },
  default: {
    regular: 'Inter, system-ui, -apple-system, Segoe UI, Roboto, sans-serif',
    medium: 'Inter, system-ui, -apple-system, Segoe UI, Roboto, sans-serif',
    semibold: 'Inter, system-ui, -apple-system, Segoe UI, Roboto, sans-serif',
    bold: 'Inter, system-ui, -apple-system, Segoe UI, Roboto, sans-serif',
    mono: 'ui-monospace, SFMono-Regular, Menlo, monospace',
  },
})!;

export const fonts = fontFamily;

export const fontWeights = {
  regular: '400',
  medium: '500',
  semibold: '600',
  bold: '700',
  heavy: '800',
} as const satisfies Record<string, TextStyle['fontWeight']>;

/** Every currency figure uses tabular numerals so decimals line up in lists. */
export const tabularNums: TextStyle = { fontVariant: ['tabular-nums'] };

type Variant = Pick<TextStyle, 'fontSize' | 'lineHeight' | 'fontWeight' | 'letterSpacing' | 'fontFamily' | 'fontVariant' | 'textTransform'>;

export const typography = {
  // Money — hero balance, card totals, list amounts
  displayMoney: { fontFamily: fonts.bold, fontSize: 44, lineHeight: 52, fontWeight: fontWeights.bold, letterSpacing: -1.2, ...tabularNums },
  titleMoney: { fontFamily: fonts.semibold, fontSize: 24, lineHeight: 30, fontWeight: fontWeights.semibold, letterSpacing: -0.4, ...tabularNums },
  bodyMoney: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 22, fontWeight: fontWeights.semibold, ...tabularNums },
  captionMoney: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, fontWeight: fontWeights.medium, ...tabularNums },

  // Text
  display: { fontFamily: fonts.bold, fontSize: 34, lineHeight: 40, fontWeight: fontWeights.bold, letterSpacing: -0.8 },
  h1: { fontFamily: fonts.bold, fontSize: 28, lineHeight: 34, fontWeight: fontWeights.bold, letterSpacing: -0.5 },
  h2: { fontFamily: fonts.semibold, fontSize: 22, lineHeight: 28, fontWeight: fontWeights.semibold, letterSpacing: -0.3 },
  h3: { fontFamily: fonts.semibold, fontSize: 18, lineHeight: 24, fontWeight: fontWeights.semibold, letterSpacing: -0.2 },
  body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 22, fontWeight: fontWeights.regular },
  bodyStrong: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 22, fontWeight: fontWeights.semibold },
  callout: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, fontWeight: fontWeights.regular },
  subhead: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 19, fontWeight: fontWeights.medium },
  caption: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, fontWeight: fontWeights.regular },
  overline: { fontFamily: fonts.semibold, fontSize: 11, lineHeight: 14, fontWeight: fontWeights.semibold, letterSpacing: 1.1, textTransform: 'uppercase' },
  mono: { fontFamily: fonts.mono, fontSize: 14, lineHeight: 20, fontWeight: fontWeights.regular },
} as const satisfies Record<string, Variant>;

export type TypographyVariant = keyof typeof typography;

/** Durations (ms) and spring configs shared by Reanimated animations. */
export const motion = {
  duration: { instant: 90, fast: 160, normal: 240, slow: 380, chart: 700 },
  spring: {
    snappy: { damping: 20, stiffness: 260, mass: 0.8 },
    gentle: { damping: 18, stiffness: 140, mass: 1 },
    sheet: { damping: 26, stiffness: 220, mass: 1 },
    bouncy: { damping: 11, stiffness: 180, mass: 0.9 },
  },
  pressScale: 0.97,
} as const;

export const zIndex = {
  base: 0,
  raised: 10,
  tabBar: 50,
  fab: 60,
  sheet: 100,
  modal: 200,
  toast: 300,
} as const;

export const layout = {
  screenPaddingX: spacing.xl,
  tabBarHeight: 64,
  fabSize: 68,
  hitSlop: { top: 10, bottom: 10, left: 10, right: 10 },
  minTouchTarget: 44,
  maxContentWidth: 640,
} as const;

/** Elevation per theme — dark mode leans on borders + glow instead of shadow. */
export function elevation(level: 0 | 1 | 2 | 3, isDark: boolean, shadowColor = '#000'): ViewStyle {
  if (level === 0) return {};
  const opacity = isDark ? [0, 0.35, 0.45, 0.55][level]! : [0, 0.06, 0.1, 0.16][level]!;
  const radius = [0, 8, 16, 28][level]!;
  const offsetY = [0, 2, 6, 12][level]!;
  return Platform.select<ViewStyle>({
    ios: { shadowColor, shadowOpacity: opacity, shadowRadius: radius, shadowOffset: { width: 0, height: offsetY } },
    android: { elevation: [0, 2, 6, 12][level]!, shadowColor },
    default: { boxShadow: `0px ${offsetY}px ${radius}px rgba(0,0,0,${opacity})` } as ViewStyle,
  })!;
}
