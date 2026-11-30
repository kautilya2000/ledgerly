import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SystemUI from 'expo-system-ui';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, useColorScheme, type ImageStyle, type TextStyle, type ViewStyle } from 'react-native';

import { darkTheme, lightTheme, type Theme } from './themes';

export type ThemePreference = 'dark' | 'light' | 'system';

const STORAGE_KEY = 'ledgerly.theme-preference';
/** The brand default is Deep Obsidian, even when the OS is in light mode. */
const DEFAULT_PREFERENCE: ThemePreference = 'dark';

interface ThemeContextValue {
  theme: Theme;
  preference: ThemePreference;
  setPreference: (preference: ThemePreference) => void;
  /** True once the stored preference has been read (avoids a light→dark flash). */
  ready: boolean;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function isPreference(value: unknown): value is ThemePreference {
  return value === 'dark' || value === 'light' || value === 'system';
}

export function ThemeProvider({
  children,
  paintWindow = true,
}: {
  children: ReactNode;
  /** Paint the native window with the theme background. Off for the see-through home-screen Jarvis card. */
  paintWindow?: boolean;
}) {
  const systemScheme = useColorScheme();
  const [preference, setPreferenceState] = useState<ThemePreference>(DEFAULT_PREFERENCE);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((stored) => {
        if (!cancelled && isPreference(stored)) setPreferenceState(stored);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const setPreference = useCallback((next: ThemePreference) => {
    setPreferenceState(next);
    AsyncStorage.setItem(STORAGE_KEY, next).catch(() => undefined);
  }, []);

  const theme = useMemo(() => {
    const resolved = preference === 'system' ? (systemScheme ?? 'dark') : preference;
    return resolved === 'light' ? lightTheme : darkTheme;
  }, [preference, systemScheme]);

  // Keep the native root view (behind screens / during transitions) in sync.
  useEffect(() => {
    if (paintWindow) SystemUI.setBackgroundColorAsync(theme.colors.background).catch(() => undefined);
  }, [theme, paintWindow]);

  const value = useMemo(() => ({ theme, preference, setPreference, ready }), [theme, preference, setPreference, ready]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useThemeContext(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside <ThemeProvider>');
  return ctx;
}

/** The active theme (colors, isDark, blur tint). */
export function useTheme(): Theme {
  return useThemeContext().theme;
}

/**
 * Theme-aware StyleSheet factory. Styles are rebuilt only when the theme changes.
 *
 *   const useStyles = makeStyles((t) => ({ card: { backgroundColor: t.colors.surface } }));
 *   const styles = useStyles();
 */
type NamedStyles = Record<string, ViewStyle | TextStyle | ImageStyle>;

export function makeStyles<T extends NamedStyles>(factory: (theme: Theme) => T) {
  return function useStyles(): T {
    const theme = useTheme();
    return useMemo(() => StyleSheet.create(factory(theme)), [theme]);
  };
}
