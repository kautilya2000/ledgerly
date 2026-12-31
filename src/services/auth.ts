import {
  GoogleSignin,
  isErrorWithCode,
  isSuccessResponse,
  statusCodes,
} from '@react-native-google-signin/google-signin';
import type { Session } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import { Platform } from 'react-native';

import { parseAuthLink } from '@/domain/authLink';
import { env } from '@/lib/env';
import { supabase } from '@/lib/supabase';

import { AppError, authLinkError, toAppError } from './errors';

/**
 * Deep link Supabase sends users back to after email confirmation and
 * password-reset links: ledgerly://auth/callback
 * Add `ledgerly://**` to Supabase → Auth → URL Configuration → Redirect URLs.
 */
export const AUTH_CALLBACK_URL = Linking.createURL('auth/callback');

export type OtpPurpose = 'signup' | 'recovery';

// ---------------------------------------------------------------------------
// Email + password
// ---------------------------------------------------------------------------

export async function signInWithEmail(email: string, password: string): Promise<void> {
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw toAppError(error);
}

/**
 * Creates the account and sends a confirmation email (link + 6-digit code).
 * Returns `needsVerification: false` when the project has email confirmation
 * turned off and a session was issued immediately.
 */
export async function signUpWithEmail(params: {
  email: string;
  password: string;
  fullName: string;
}): Promise<{ needsVerification: boolean }> {
  const { data, error } = await supabase.auth.signUp({
    email: params.email.trim(),
    password: params.password,
    options: {
      emailRedirectTo: AUTH_CALLBACK_URL,
      data: { full_name: params.fullName.trim() },
    },
  });
  if (error) throw toAppError(error);

  // With email enumeration protection on, an existing address returns a user
  // with no identities instead of an error.
  if (data.user && (data.user.identities?.length ?? 0) === 0) {
    throw new AppError('user_already_exists', 'An account with this email already exists. Try signing in instead.');
  }
  return { needsVerification: !data.session };
}

export async function resendSignupEmail(email: string): Promise<void> {
  const { error } = await supabase.auth.resend({
    type: 'signup',
    email: email.trim(),
    options: { emailRedirectTo: AUTH_CALLBACK_URL },
  });
  if (error) throw toAppError(error);
}

export async function sendPasswordReset(email: string): Promise<void> {
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
    redirectTo: AUTH_CALLBACK_URL,
  });
  if (error) throw toAppError(error);
}

/**
 * Verify the 6-digit code from a confirmation or reset email. Works across
 * devices (unlike PKCE links, which must be opened on the requesting device).
 */
export async function verifyEmailCode(email: string, token: string, purpose: OtpPurpose): Promise<void> {
  const { error } = await supabase.auth.verifyOtp({
    email: email.trim(),
    token: token.trim(),
    type: purpose === 'signup' ? 'signup' : 'recovery',
  });
  if (error) throw toAppError(error);
}

export async function updatePassword(newPassword: string): Promise<void> {
  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) throw toAppError(error);
}

/**
 * Handle ledgerly://auth/callback?code=… from a confirmation / reset email.
 * Returns the session it established (see domain/authLink.ts for what's refused).
 */
export async function completeAuthFromUrl(url: string): Promise<Session | null> {
  const link = parseAuthLink(url);
  if (link.kind === 'error') throw authLinkError(link.errorCode);
  if (link.kind === 'none') return null;
  const { data, error } = await supabase.auth.exchangeCodeForSession(link.code);
  if (error) throw toAppError(error);
  return data.session;
}

// ---------------------------------------------------------------------------
// Google
// ---------------------------------------------------------------------------

let googleConfigured = false;

function configureGoogle() {
  if (googleConfigured || Platform.OS === 'web') return;
  if (!env.googleWebClientId) {
    throw new AppError('google_not_configured', 'Google Sign-In is not configured for this build.');
  }
  GoogleSignin.configure({
    webClientId: env.googleWebClientId,
    iosClientId: env.googleIosClientId ?? undefined,
    scopes: ['email', 'profile'],
    offlineAccess: false,
  });
  googleConfigured = true;
}

/**
 * Native one-tap Google Sign-In, then exchange the Google ID token for a
 * Supabase session. Returns false if the user cancelled.
 */
export async function signInWithGoogle(): Promise<boolean> {
  if (Platform.OS === 'web') {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: typeof window !== 'undefined' ? window.location.origin : undefined },
    });
    if (error) throw toAppError(error);
    return true;
  }

  configureGoogle();
  try {
    if (Platform.OS === 'android') await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const response = await GoogleSignin.signIn();
    if (!isSuccessResponse(response)) return false;

    const idToken = response.data.idToken;
    if (!idToken) {
      throw new AppError('google_no_id_token', 'Google did not return an ID token. Check the web client ID.');
    }

    const { error } = await supabase.auth.signInWithIdToken({ provider: 'google', token: idToken });
    if (error) throw toAppError(error);
    return true;
  } catch (error) {
    if (isErrorWithCode(error)) {
      if (error.code === statusCodes.SIGN_IN_CANCELLED) return false;
      if (error.code === statusCodes.IN_PROGRESS) return false;
      if (error.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
        throw new AppError('play_services', 'Google Play Services is unavailable on this device.');
      }
    }
    throw toAppError(error, 'Google sign-in failed. Please try again.');
  }
}

// ---------------------------------------------------------------------------
// Session
// ---------------------------------------------------------------------------

export async function signOut(): Promise<void> {
  if (Platform.OS !== 'web' && googleConfigured) {
    await GoogleSignin.signOut().catch(() => undefined);
  }
  // 'local' signs out this device only; other devices keep their sessions.
  const { error } = await supabase.auth.signOut({ scope: 'local' });
  if (error) throw toAppError(error);
}

/** Which providers the signed-in user has linked ("email", "google"). */
export function linkedProviders(session: Session | null): string[] {
  const providers = session?.user.app_metadata?.providers;
  return Array.isArray(providers) ? (providers as string[]) : [];
}
