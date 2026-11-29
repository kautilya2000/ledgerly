import * as LocalAuthentication from 'expo-local-authentication';
import { Platform } from 'react-native';

export type BiometricKind = 'face' | 'fingerprint' | 'iris' | 'passcode';

export interface BiometricSupport {
  available: boolean;
  /** Hardware present but nothing enrolled (prompt the user to set it up in Settings). */
  notEnrolled: boolean;
  kind: BiometricKind;
  /** "Face ID", "Touch ID", "Fingerprint", "Face Unlock"… */
  label: string;
}

export async function getBiometricSupport(): Promise<BiometricSupport> {
  if (Platform.OS === 'web') return { available: false, notEnrolled: false, kind: 'passcode', label: 'Passcode' };

  const [hasHardware, enrolled, types] = await Promise.all([
    LocalAuthentication.hasHardwareAsync(),
    LocalAuthentication.isEnrolledAsync(),
    LocalAuthentication.supportedAuthenticationTypesAsync(),
  ]);

  const T = LocalAuthentication.AuthenticationType;
  let kind: BiometricKind = 'passcode';
  if (types.includes(T.FACIAL_RECOGNITION)) kind = 'face';
  else if (types.includes(T.FINGERPRINT)) kind = 'fingerprint';
  else if (types.includes(T.IRIS)) kind = 'iris';

  const label =
    kind === 'face'
      ? Platform.OS === 'ios'
        ? 'Face ID'
        : 'Face Unlock'
      : kind === 'fingerprint'
        ? Platform.OS === 'ios'
          ? 'Touch ID'
          : 'Fingerprint'
        : kind === 'iris'
          ? 'Iris'
          : 'Device passcode';

  return { available: hasHardware && enrolled, notEnrolled: hasHardware && !enrolled, kind, label };
}

/**
 * Prompt for biometrics, falling back to the device passcode so a user whose
 * face/finger isn't recognised is never locked out of their own data.
 */
export async function authenticate(reason: string): Promise<boolean> {
  if (Platform.OS === 'web') return true;
  const result = await LocalAuthentication.authenticateAsync({
    promptMessage: reason,
    cancelLabel: 'Cancel',
    disableDeviceFallback: false,
    fallbackLabel: 'Use passcode',
  });
  return result.success;
}
