import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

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
  /** Runtime only: the biometric lock screen is showing (nothing may listen or render data). */
  appLocked: boolean;
  hydrated: boolean;

  setBiometricLockEnabled: (enabled: boolean) => void;
  setRelockAfterSeconds: (seconds: number) => void;
  setWakeWordEnabled: (enabled: boolean) => void;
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
      appLocked: false,
      hydrated: false,

      setBiometricLockEnabled: (biometricLockEnabled) => set({ biometricLockEnabled }),
      setRelockAfterSeconds: (relockAfterSeconds) => set({ relockAfterSeconds }),
      setWakeWordEnabled: (wakeWordEnabled) => set({ wakeWordEnabled }),
      setAppLocked: (appLocked) => set({ appLocked }),
      // A different person may sign in next on this device.
      resetForSignOut: () => set({ biometricLockEnabled: false, wakeWordEnabled: false }),
    }),
    {
      name: 'ledgerly.device-settings',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ biometricLockEnabled, relockAfterSeconds, wakeWordEnabled }) => ({ biometricLockEnabled, relockAfterSeconds, wakeWordEnabled }),
      onRehydrateStorage: () => () => {
        useDeviceSettingsStore.setState({ hydrated: true });
      },
    },
  ),
);
