import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import {
  createHousehold as createRequest,
  fetchMembers,
  fetchMyHouseholds,
  joinHousehold as joinRequest,
  leaveHousehold as leaveRequest,
  regenerateInviteCode as regenerateRequest,
  removeMember as removeRequest,
  renameHousehold as renameRequest,
  setMemberRole as setRoleRequest,
  type HouseholdWithRole,
} from '@/services/households';
import type { HouseholdRole } from '@/types/database';
import type { HouseholdMember, ViewMode } from '@/types/domain';

import { useSessionStore } from './sessionStore';

interface HouseholdState {
  households: HouseholdWithRole[];
  members: HouseholdMember[];
  loading: boolean;
  error: string | null;
  /** Dashboard scope. Persisted per device; forced to 'personal' without a household. */
  viewMode: ViewMode;

  refresh: () => Promise<void>;
  refreshMembers: () => Promise<void>;
  setActiveHousehold: (householdId: string | null) => Promise<void>;
  setViewMode: (mode: ViewMode) => void;
  create: (name: string, currency: string) => Promise<void>;
  join: (code: string) => Promise<string>;
  leave: (householdId: string) => Promise<void>;
  rename: (householdId: string, name: string) => Promise<void>;
  removeMember: (userId: string) => Promise<void>;
  setMemberRole: (userId: string, role: HouseholdRole) => Promise<void>;
  regenerateInviteCode: () => Promise<void>;
  reset: () => void;
}

function activeId(): string | null {
  return useSessionStore.getState().profile?.active_household_id ?? null;
}

export const useHouseholdStore = create<HouseholdState>()(
  persist(
    (set, get) => ({
      households: [],
      members: [],
      loading: false,
      error: null,
      viewMode: 'personal',

      refresh: async () => {
        const userId = useSessionStore.getState().user?.id;
        if (!userId) return;
        set({ loading: true, error: null });
        try {
          const households = await fetchMyHouseholds(userId);
          set({ households });

          // Keep profile.active_household_id pointing at a household we belong to.
          const current = activeId();
          const stillMember = current && households.some((h) => h.id === current);
          if (!stillMember) {
            const fallback = households[0]?.id ?? null;
            if (fallback !== current) await get().setActiveHousehold(fallback);
          }
          if (households.length === 0) set({ viewMode: 'personal', members: [] });
          await get().refreshMembers();
        } catch (error) {
          set({ error: error instanceof Error ? error.message : 'Could not load households' });
        } finally {
          set({ loading: false });
        }
      },

      refreshMembers: async () => {
        const id = activeId();
        if (!id) {
          set({ members: [] });
          return;
        }
        const members = await fetchMembers(id);
        if (activeId() === id) set({ members });
      },

      setActiveHousehold: async (householdId) => {
        await useSessionStore.getState().updateProfile({ active_household_id: householdId });
        set({ members: [] });
        if (householdId) await get().refreshMembers();
        else set({ viewMode: 'personal' });
      },

      setViewMode: (mode) => {
        if (mode === 'family' && !activeId()) return;
        set({ viewMode: mode });
      },

      create: async (name, currency) => {
        const household = await createRequest(name, currency);
        await useSessionStore.getState().loadProfile(); // RPC set active_household_id
        await get().refresh();
        if (activeId() === household.id) set({ viewMode: 'family' });
      },

      join: async (code) => {
        const household = await joinRequest(code);
        await useSessionStore.getState().loadProfile();
        await get().refresh();
        set({ viewMode: 'family' });
        return household.name;
      },

      leave: async (householdId) => {
        await leaveRequest(householdId);
        await useSessionStore.getState().loadProfile();
        await get().refresh();
      },

      rename: async (householdId, name) => {
        await renameRequest(householdId, name);
        set({ households: get().households.map((h) => (h.id === householdId ? { ...h, name: name.trim() } : h)) });
      },

      removeMember: async (userId) => {
        const id = activeId();
        if (!id) return;
        await removeRequest(id, userId);
        await get().refresh();
      },

      setMemberRole: async (userId, role) => {
        const id = activeId();
        if (!id) return;
        await setRoleRequest(id, userId, role);
        await get().refreshMembers();
      },

      regenerateInviteCode: async () => {
        const id = activeId();
        if (!id) return;
        const code = await regenerateRequest(id);
        set({ households: get().households.map((h) => (h.id === id ? { ...h, invite_code: code } : h)) });
      },

      reset: () => set({ households: [], members: [], error: null, viewMode: 'personal' }),
    }),
    {
      name: 'ledgerly.household',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({ viewMode: state.viewMode }),
    },
  ),
);

/** The household the dashboard's Family view and new shared entries target. */
export function useActiveHousehold(): HouseholdWithRole | null {
  const id = useSessionStore((s) => s.profile?.active_household_id ?? null);
  const households = useHouseholdStore((s) => s.households);
  return households.find((h) => h.id === id) ?? null;
}

/** Effective scope: 'family' only when a household is actually active. */
export function useEffectiveViewMode(): ViewMode {
  const household = useActiveHousehold();
  const mode = useHouseholdStore((s) => s.viewMode);
  return household ? mode : 'personal';
}
