import type { Session, User } from '@supabase/supabase-js';
import { create } from 'zustand';

import { getCountry } from '@/constants/countries';
import { fetchProfile, updateProfile as updateProfileRequest } from '@/services/profile';
import { setDisplayLocale } from '@/utils/currency';
import type { TablesUpdate } from '@/types/database';
import type { Profile } from '@/types/domain';

export type AuthStatus = 'loading' | 'signedOut' | 'signedIn';

interface SessionState {
  status: AuthStatus;
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  profileError: string | null;
  /** Set when the user arrived through a password-reset link/code. */
  passwordRecovery: boolean;
  /** Invite code from a join link opened while signed out; consumed after sign-in. */
  pendingInviteCode: string | null;

  setSession: (session: Session | null) => void;
  loadProfile: () => Promise<Profile | null>;
  updateProfile: (patch: TablesUpdate<'profiles'>) => Promise<void>;
  setPasswordRecovery: (value: boolean) => void;
  setPendingInviteCode: (code: string | null) => void;
}

export const useSessionStore = create<SessionState>((set, get) => ({
  status: 'loading',
  session: null,
  user: null,
  profile: null,
  profileError: null,
  passwordRecovery: false,
  pendingInviteCode: null,

  setSession: (session) => {
    const previousUserId = get().user?.id;
    const nextUserId = session?.user.id;
    set({
      session,
      user: session?.user ?? null,
      status: session ? 'signedIn' : 'signedOut',
      // Drop the cached profile when the account changes.
      ...(previousUserId !== nextUserId ? { profile: null, profileError: null } : null),
      ...(session ? null : { passwordRecovery: false }),
    });
  },

  loadProfile: async () => {
    const userId = get().user?.id;
    if (!userId) return null;
    try {
      // The profile row is written by a trigger on sign-up; on a brand-new
      // account it can lag the session by a moment, so retry briefly.
      let profile: Profile | null = null;
      for (let attempt = 0; attempt < 3 && !profile; attempt += 1) {
        profile = await fetchProfile(userId);
        if (!profile) await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
      }
      if (get().user?.id === userId) set({ profile, profileError: profile ? null : 'Profile not found' });
      return profile;
    } catch (error) {
      set({ profileError: error instanceof Error ? error.message : 'Could not load profile' });
      return null;
    }
  },

  updateProfile: async (patch) => {
    const userId = get().user?.id;
    if (!userId) return;
    const previous = get().profile;
    // Optimistic: settings toggles should feel instant.
    if (previous) set({ profile: { ...previous, ...patch } as Profile });
    try {
      const profile = await updateProfileRequest(userId, patch);
      set({ profile });
    } catch (error) {
      set({ profile: previous });
      throw error;
    }
  },

  setPasswordRecovery: (passwordRecovery) => set({ passwordRecovery }),
  setPendingInviteCode: (pendingInviteCode) => set({ pendingInviteCode }),
}));

/** Display name with sensible fallbacks: profile name → Google name → email local part. */
export function displayNameOf(profile: Profile | null, user: User | null): string {
  const fromMeta = (user?.user_metadata?.full_name ?? user?.user_metadata?.name) as string | undefined;
  const email = profile?.email ?? user?.email ?? '';
  return profile?.full_name?.trim() || fromMeta?.trim() || email.split('@')[0] || 'You';
}

// Format every amount the way the signed-in user reads numbers (their country's locale).
useSessionStore.subscribe((state, prev) => {
  if (state.profile?.country !== prev.profile?.country) {
    setDisplayLocale(getCountry(state.profile?.country)?.locale ?? null);
  }
});
