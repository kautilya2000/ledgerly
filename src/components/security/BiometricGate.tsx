import * as Haptics from 'expo-haptics';
import { Fingerprint, ScanFace } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, StyleSheet, View, type AppStateStatus } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BrandMark } from '@/components/auth/AuthScaffold';
import { Button, Text } from '@/components/ui';
import { env } from '@/lib/env';
import { signOut } from '@/services/auth';
import { authenticate, getBiometricSupport, type BiometricSupport } from '@/services/biometrics';
import { useDeviceSettingsStore } from '@/stores/deviceSettingsStore';
import { useSessionStore } from '@/stores/sessionStore';
import { spacing, useTheme, zIndex } from '@/theme';

/**
 * Covers the app with a lock screen when biometric lock is on:
 *  - on cold start while signed in,
 *  - after the app has been in the background longer than the re-lock delay.
 * Also shows a privacy cover while the app is in the app switcher so balances
 * don't appear in the OS snapshot.
 */
export function BiometricGate({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const enabled = useDeviceSettingsStore((s) => s.biometricLockEnabled);
  const hydrated = useDeviceSettingsStore((s) => s.hydrated);
  const relockAfter = useDeviceSettingsStore((s) => s.relockAfterSeconds);
  const status = useSessionStore((s) => s.status);
  const signedIn = status === 'signedIn';

  const active = enabled && signedIn;
  const [locked, setLocked] = useState(true);
  const [obscured, setObscured] = useState(false);
  const [support, setSupport] = useState<BiometricSupport | null>(null);
  const [failed, setFailed] = useState(false);
  const backgroundedAt = useRef<number | null>(null);
  const prompting = useRef(false);

  useEffect(() => {
    getBiometricSupport().then(setSupport).catch(() => undefined);
  }, []);

  const unlock = useCallback(async () => {
    if (prompting.current) return;
    prompting.current = true;
    try {
      const ok = await authenticate(`Unlock ${env.appName}`);
      if (ok) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
        setLocked(false);
        setFailed(false);
      } else {
        setFailed(true);
      }
    } finally {
      prompting.current = false;
    }
  }, []);

  // Cold start: once settings and the stored session are known, lock if the
  // feature is on. (Turning it on later in Settings doesn't lock immediately —
  // the user just authenticated to enable it.)
  const startChecked = useRef(false);
  useEffect(() => {
    if (!hydrated || status === 'loading' || startChecked.current) return;
    startChecked.current = true;
    if (active) void unlock();
    else setLocked(false);
  }, [hydrated, status, active, unlock]);

  useEffect(() => {
    if (!active) setLocked(false);
  }, [active]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (next: AppStateStatus) => {
      if (!active) return;
      // 'inactive' also fires while the Face ID sheet is up, so it only
      // obscures; re-locking is decided on 'background' → 'active'.
      if (next === 'inactive' && !prompting.current) setObscured(true);
      if (next === 'background') {
        setObscured(true);
        backgroundedAt.current = Date.now();
      }
      if (next === 'active') {
        setObscured(false);
        const since = backgroundedAt.current;
        backgroundedAt.current = null;
        if (since !== null && (Date.now() - since) / 1000 >= relockAfter) {
          setLocked(true);
          void unlock();
        }
      }
    });
    return () => sub.remove();
  }, [active, relockAfter, unlock]);

  const showLock = active && (locked || !hydrated);
  const showCover = active && obscured && !showLock;

  useEffect(() => {
    useDeviceSettingsStore.getState().setAppLocked(showLock);
  }, [showLock]);
  const Icon = support?.kind === 'face' ? ScanFace : Fingerprint;

  return (
    <View style={{ flex: 1 }}>
      {children}
      {showCover ? (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.background, zIndex: zIndex.toast, alignItems: 'center', justifyContent: 'center' }]}>
          <BrandMark size={72} />
        </View>
      ) : null}
      {showLock ? (
        <Animated.View
          entering={FadeIn.duration(120)}
          exiting={FadeOut.duration(200)}
          accessibilityViewIsModal
          style={[
            StyleSheet.absoluteFill,
            {
              zIndex: zIndex.toast,
              backgroundColor: colors.background,
              alignItems: 'center',
              justifyContent: 'center',
              paddingHorizontal: spacing.xxxl,
              paddingBottom: insets.bottom,
              gap: spacing.xl,
            },
          ]}
        >
          <BrandMark size={72} />
          <View style={{ alignItems: 'center', gap: spacing.sm }}>
            <Text variant="h2">{env.appName} is locked</Text>
            <Text variant="callout" color="textSecondary" align="center">
              {failed ? 'Authentication was cancelled or not recognised.' : `Use ${support?.label ?? 'biometrics'} to view your finances.`}
            </Text>
          </View>
          <Button
            label={`Unlock with ${support?.label ?? 'biometrics'}`}
            icon={<Icon size={20} color={colors.textOnAccent} />}
            onPress={() => void unlock()}
            fullWidth
          />
          <Button
            label="Sign out"
            variant="ghost"
            onPress={() => {
              useDeviceSettingsStore.getState().resetForSignOut();
              void signOut().catch(() => undefined);
            }}
          />
        </Animated.View>
      ) : null}
    </View>
  );
}
