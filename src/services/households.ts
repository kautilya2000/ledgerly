import * as Linking from 'expo-linking';

import { env } from '@/lib/env';
import { currentSupabaseConfig } from '@/lib/supabase';
import { setupLink } from '@/lib/supabaseConfig';
import { supabase } from '@/lib/supabase';
import type { HouseholdRole } from '@/types/database';
import type { Household, HouseholdMember } from '@/types/domain';

import { AppError, toAppError } from './errors';

export interface HouseholdWithRole extends Household {
  myRole: HouseholdRole;
  memberCount: number;
}

/** Invite codes are 8 chars from an unambiguous alphabet (see generate_invite_code()). */
export function normalizeInviteCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function isValidInviteCode(code: string): boolean {
  return /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}$/.test(normalizeInviteCode(code));
}

/** "ABCD2345" → "ABCD-2345" for display. */
export function formatInviteCode(code: string): string {
  const c = normalizeInviteCode(code);
  return c.length === 8 ? `${c.slice(0, 4)}-${c.slice(4)}` : c;
}

/** ledgerly://join/ABCD2345 */
export function inviteLink(code: string): string {
  return Linking.createURL(`join/${normalizeInviteCode(code)}`);
}

export function inviteMessage(household: Pick<Household, 'name' | 'invite_code'>): string {
  const code = formatInviteCode(household.invite_code);
  const config = currentSupabaseConfig();
  // Apps configured on the device (not at build time) need the setup link first.
  const setup = config?.source === 'device' ? `First, connect the app to our database: ${setupLink(config)}\n\n` : '';
  return (
    `Join our family budget "${household.name}" on ${env.appName}.\n\n` +
    setup +
    `Then open this link on your phone: ${inviteLink(household.invite_code)}\n` +
    `Or enter invite code ${code} in Profile → Join with invite code.`
  );
}

export async function fetchMyHouseholds(userId: string): Promise<HouseholdWithRole[]> {
  const { data, error } = await supabase
    .from('household_members')
    .select('role, household:households(*, household_members(count))')
    .eq('user_id', userId)
    .order('joined_at', { ascending: true });
  if (error) throw toAppError(error);

  return (data ?? []).flatMap((row) => {
    const h = row.household as (Household & { household_members: { count: number }[] }) | null;
    if (!h) return [];
    const { household_members, ...household } = h;
    return [{ ...household, myRole: row.role, memberCount: household_members[0]?.count ?? 1 }];
  });
}

export async function fetchMembers(householdId: string): Promise<HouseholdMember[]> {
  const { data, error } = await supabase
    .from('household_members')
    .select('household_id, user_id, role, joined_at, profile:profiles(id, full_name, email, avatar_url)')
    .eq('household_id', householdId)
    .order('joined_at', { ascending: true });
  if (error) throw toAppError(error);

  const rank: Record<HouseholdRole, number> = { owner: 0, admin: 1, member: 2 };
  return ((data ?? []) as unknown as HouseholdMember[]).sort((a, b) => rank[a.role] - rank[b.role]);
}

export async function createHousehold(name: string, currency: string): Promise<Household> {
  const trimmed = name.trim();
  if (!trimmed) throw new AppError('validation', 'Give your household a name.');
  const { data, error } = await supabase.rpc('create_household', { p_name: trimmed, p_currency: currency });
  if (error) throw toAppError(error);
  return data;
}

export async function joinHousehold(code: string): Promise<Household> {
  const normalized = normalizeInviteCode(code);
  if (!isValidInviteCode(normalized)) {
    throw new AppError('validation', 'Invite codes are 8 letters and numbers, like ABCD-2345.');
  }
  const { data, error } = await supabase.rpc('join_household', { p_invite_code: normalized });
  if (error) throw toAppError(error);
  return data;
}

export async function leaveHousehold(householdId: string): Promise<void> {
  const { error } = await supabase.rpc('leave_household', { p_household_id: householdId });
  if (error) throw toAppError(error);
}

export async function removeMember(householdId: string, userId: string): Promise<void> {
  const { error } = await supabase.rpc('remove_household_member', { p_household_id: householdId, p_user_id: userId });
  if (error) throw toAppError(error);
}

export async function setMemberRole(householdId: string, userId: string, role: HouseholdRole): Promise<void> {
  const { error } = await supabase.rpc('set_household_member_role', {
    p_household_id: householdId,
    p_user_id: userId,
    p_role: role,
  });
  if (error) throw toAppError(error);
}

export async function regenerateInviteCode(householdId: string): Promise<string> {
  const { data, error } = await supabase.rpc('regenerate_invite_code', { p_household_id: householdId });
  if (error) throw toAppError(error);
  return data;
}

export async function renameHousehold(householdId: string, name: string): Promise<void> {
  const trimmed = name.trim();
  if (!trimmed) throw new AppError('validation', 'Give your household a name.');
  const { error } = await supabase.from('households').update({ name: trimmed }).eq('id', householdId);
  if (error) throw toAppError(error);
}
