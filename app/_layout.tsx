import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { BiometricGate } from '@/components/security/BiometricGate';
import { SupabaseSetupScreen } from '@/components/setup/SupabaseSetupScreen';
import { useAuthBootstrap } from '@/hooks/useAuthBootstrap';
import { configureSupabase } from '@/lib/supabase';
import { buildTimeConfig, loadDeviceConfig } from '@/lib/supabaseConfig';
import { useDeviceSettingsStore } from '@/stores/deviceSettingsStore';
import { useSessionStore } from '@/stores/sessionStore';
import { ThemeProvider, useThemeContext } from '@/theme';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

type ConfigState = 'loading' | 'ready' | 'missing';

/** Connects to Supabase (compiled-in values, or ones saved on the device) before anything else renders. */
function RootNavigator() {
  const { ready: themeReady } = useThemeContext();
  const [config, setConfig] = useState<ConfigState>(buildTimeConfig() ? 'ready' : 'loading');

  useEffect(() => {
    if (config !== 'loading') return;
    loadDeviceConfig()
      .then((saved) => {
        if (saved) configureSupabase(saved);
        setConfig(saved ? 'ready' : 'missing');
      })
      .catch(() => setConfig('missing'));
  }, [config]);

  useEffect(() => {
    if (themeReady && config === 'missing') SplashScreen.hideAsync().catch(() => undefined);
  }, [themeReady, config]);

  if (!themeReady || config === 'loading') return null;
  if (config === 'missing') {
    return (
      <SupabaseSetupScreen
        onConfigured={(c) => {
          configureSupabase(c);
          setConfig('ready');
        }}
      />
    );
  }
  return <AppNavigator />;
}

function AppNavigator() {
  const { theme, ready: themeReady } = useThemeContext();
  const status = useSessionStore((s) => s.status);
  const passwordRecovery = useSessionStore((s) => s.passwordRecovery);
  const settingsHydrated = useDeviceSettingsStore((s) => s.hydrated);
  useAuthBootstrap();

  // Keep the splash up until we know the theme, the session and whether the
  // biometric lock applies — so balances never flash before the lock screen.
  const ready = themeReady && settingsHydrated && status !== 'loading';
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => undefined);
  }, [ready]);

  if (!ready) return null;

  const signedIn = status === 'signedIn';

  return (
    <>
      <StatusBar style={theme.statusBarStyle} />
      <BiometricGate>
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: theme.colors.background },
            animation: 'fade',
          }}
        >
          <Stack.Protected guard={signedIn && !passwordRecovery}>
            <Stack.Screen name="(app)" />
          </Stack.Protected>
          <Stack.Protected guard={signedIn && passwordRecovery}>
            <Stack.Screen name="reset-password" />
          </Stack.Protected>
          <Stack.Protected guard={!signedIn}>
            <Stack.Screen name="(auth)" />
          </Stack.Protected>
          {/* Deep-link targets reachable in any state */}
          <Stack.Screen name="auth/callback" />
          <Stack.Screen name="join/[code]" options={{ animation: 'slide_from_bottom' }} />
          <Stack.Screen name="setup" />
        </Stack>
      </BiometricGate>
    </>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider>
          <RootNavigator />
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
