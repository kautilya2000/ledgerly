import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { BrandMark } from '@/components/auth/AuthScaffold';
import { BiometricGate } from '@/components/security/BiometricGate';
import { Card, Text } from '@/components/ui';
import { useAuthBootstrap } from '@/hooks/useAuthBootstrap';
import { missingRequiredEnv } from '@/lib/env';
import { useDeviceSettingsStore } from '@/stores/deviceSettingsStore';
import { useSessionStore } from '@/stores/sessionStore';
import { layout, spacing, ThemeProvider, useTheme, useThemeContext } from '@/theme';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

const missingEnv = missingRequiredEnv();

/** Shown instead of the app when .env hasn't been filled in. */
function SetupRequired() {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: colors.background, justifyContent: 'center', padding: layout.screenPaddingX, gap: spacing.xl }}>
      <BrandMark />
      <Text variant="h1">Finish setup</Text>
      <Card>
        <Text variant="callout" color="textSecondary">
          Copy .env.example to .env, fill in these values from Supabase → Project Settings → API, then restart the bundler:
        </Text>
        {missingEnv.map((name) => (
          <Text key={name} variant="mono" style={{ marginTop: spacing.sm }}>
            {name}
          </Text>
        ))}
      </Card>
    </View>
  );
}

function RootNavigator() {
  const { theme, ready: themeReady } = useThemeContext();
  const status = useSessionStore((s) => s.status);
  const passwordRecovery = useSessionStore((s) => s.passwordRecovery);
  const settingsHydrated = useDeviceSettingsStore((s) => s.hydrated);
  useAuthBootstrap();

  // Keep the splash up until we know the theme, the session and whether the
  // biometric lock applies — so balances never flash before the lock screen.
  const ready = themeReady && settingsHydrated && (status !== 'loading' || missingEnv.length > 0);
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => undefined);
  }, [ready]);

  if (!ready) return null;

  const signedIn = status === 'signedIn';

  return (
    <>
      <StatusBar style={theme.statusBarStyle} />
      {missingEnv.length > 0 ? (
        <SetupRequired />
      ) : (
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
          </Stack>
        </BiometricGate>
      )}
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
