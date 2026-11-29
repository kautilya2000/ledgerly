import { router, Stack, useSegments } from 'expo-router';
import { useEffect } from 'react';
import { Platform, View } from 'react-native';

import { ToastHost } from '@/components/ui';
import { AppIntentHandler } from '@/components/voice/AppIntentHandler';
import { useSessionStore } from '@/stores/sessionStore';
import { useTheme } from '@/theme';

export const unstable_settings = {
  initialRouteName: '(tabs)',
};

export default function AppLayout() {
  const { colors } = useTheme();
  const pendingInviteCode = useSessionStore((s) => s.pendingInviteCode);

  // First run: pick a country (sets the currency) before anything else.
  const needsOnboarding = useSessionStore((s) => s.profile !== null && !s.profile.country);
  const segments = useSegments();
  const onOnboarding = segments[segments.length - 1] === 'onboarding';
  useEffect(() => {
    if (needsOnboarding && !onOnboarding) router.replace('/onboarding');
  }, [needsOnboarding, onOnboarding]);

  // Finish a family invite that was opened while signed out.
  useEffect(() => {
    if (!pendingInviteCode) return;
    useSessionStore.getState().setPendingInviteCode(null);
    router.push({ pathname: '/join/[code]', params: { code: pendingInviteCode } });
  }, [pendingInviteCode]);

  return (
    <View style={{ flex: 1 }}>
    <Stack
      screenOptions={{
        headerShown: true,
        headerShadowVisible: false,
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.textPrimary,
        headerTitleStyle: { color: colors.textPrimary },
        headerBackButtonDisplayMode: 'minimal',
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="household/create" options={{ title: 'Create household', presentation: 'modal' }} />
      <Stack.Screen name="household/join" options={{ title: 'Join household', presentation: 'modal' }} />
      <Stack.Screen name="household/manage" options={{ title: 'Family' }} />
      <Stack.Screen name="account/edit" options={{ title: 'Edit profile', presentation: 'modal' }} />
      <Stack.Screen name="account/password" options={{ title: 'Change password', presentation: 'modal' }} />
      <Stack.Screen name="settings/country" options={{ title: 'Country & currency' }} />
      <Stack.Screen name="onboarding" options={{ headerShown: false, gestureEnabled: false, animation: 'fade' }} />
      <Stack.Screen name="design-system" options={{ title: 'Design system' }} />
      <Stack.Screen
        name="transaction/editor"
        options={{
          title: 'Add entry',
          // Native bottom sheet on iOS; full modal on Android (where sheets with
          // a keyboard and scrolling content are less reliable).
          presentation: Platform.OS === 'ios' ? 'formSheet' : 'modal',
          sheetAllowedDetents: [0.94],
          sheetGrabberVisible: true,
          sheetCornerRadius: 28,
          headerShown: true,
        }}
      />
      <Stack.Screen name="transactions" options={{ title: 'All activity' }} />
      <Stack.Screen name="report-range" options={{ title: 'Custom statement', presentation: 'modal' }} />
      <Stack.Screen
        name="jarvis"
        options={{ presentation: 'transparentModal', animation: 'fade', headerShown: false, contentStyle: { backgroundColor: 'transparent' } }}
      />
    </Stack>
    {/* Above every signed-in screen, including pushed ones and sheets' parents. */}
    <ToastHost />
    {/* Siri / Shortcuts requests (iOS; no-op elsewhere). */}
    <AppIntentHandler />
    </View>
  );
}
