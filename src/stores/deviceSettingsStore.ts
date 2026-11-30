import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { JarvisLanguageCode } from '@/constants/jarvisLanguages';

/**
 * Settings that belong to this phone rather than the account: they depend on
 * the device's biometric hardware and microphone permission.
 */
interface DeviceSettingsState {
  biometricLockEnabled: boolean;
  /** Re-lock after the app has been in the background this long. */
  relockAfterSeconds: number;
  /** Hands-free "Hey Jarvis" listening while the app is open. */
  wakeWordEnabled: boolean;
  /** Language Jarvis listens in (English, Telugu or Hindi). */
  jarvisLanguage: JarvisLanguageCode;
  /** Android Auto: keep the "Jarvis" conversation posted so expenses can be logged from the car. */
  carConversationEnabled: boolean;
  /** Runtime only: the biometric lock screen is showing (nothing may listen or render data). */
  appLocked: boolean;
  hydrated: boolean;

  setBiometricLockEnabled: (enabled: boolean) => void;
  setRelockAfterSeconds: (seconds: number) => void;
  setWakeWordEnabled: (enabled: boolean) => void;
  setJarvisLanguage: (language: JarvisLanguageCode) => void;
  setCarConversationEnabled: (enabled: boolean) => void;
  setAppLocked: (locked: boolean) => void;
  resetForSignOut: () => void;
}

export const RELOCK_OPTIONS = [
  { seconds: 0, label: 'Immediately' },
  { seconds: 60, label: 'After 1 minute' },
  { seconds: 300, label: 'After 5 minutes' },
  { seconds: 900, label: 'After 15 minutes' },
] as const;

export const useDeviceSettingsStore = create<DeviceSettingsState>()(
  persist(
    (set) => ({
      biometricLockEnabled: false,
      relockAfterSeconds: 60,
      wakeWordEnabled: false,
      jarvisLanguage: 'en',
      carConversationEnabled: false,
      appLocked: false,
      hydrated: false,

      setBiometricLockEnabled: (biometricLockEnabled) => set({ biometricLockEnabled }),
      setRelockAfterSeconds: (relockAfterSeconds) => set({ relockAfterSeconds }),
      setWakeWordEnabled: (wakeWordEnabled) => set({ wakeWordEnabled }),
      setJarvisLanguage: (jarvisLanguage) => set({ jarvisLanguage }),
      setCarConversationEnabled: (carConversationEnabled) => set({ carConversationEnabled }),
      setAppLocked: (appLocked) => set({ appLocked }),
      // A different person may sign in next on this device.
      resetForSignOut: () =>
        set({ biometricLockEnabled: false, wakeWordEnabled: false, carConversationEnabled: false }),
    }),
    {
      name: 'ledgerly.device-settings',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({
        biometricLockEnabled,
        relockAfterSeconds,
        wakeWordEnabled,
        jarvisLanguage,
        carConversationEnabled,
      }) => ({
        biometricLockEnabled,
        relockAfterSeconds,
        wakeWordEnabled,
        jarvisLanguage,
        carConversationEnabled,
      }),
      onRehydrateStorage: () => () => {
        useDeviceSettingsStore.setState({ hydrated: true });
      },
    },
  ),
);
