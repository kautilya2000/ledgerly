import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { Copy, DoorOpen, RefreshCw, Share2 } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, RefreshControl, ScrollView, Share, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar, Button, Card, InlineMessage, ListRow, Text, TextField } from '@/components/ui';
import { formatInviteCode, inviteMessage } from '@/services/households';
import { useActiveHousehold, useHouseholdStore } from '@/stores/householdStore';
import { useSessionStore } from '@/stores/sessionStore';
import { layout, radii, spacing, useTheme } from '@/theme';
import type { HouseholdRole } from '@/types/database';
import type { HouseholdMember } from '@/types/domain';

const ROLE_LABEL: Record<HouseholdRole, string> = { owner: 'Owner', admin: 'Admin', member: 'Member' };

function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : 'Something went wrong.';
}

export default function ManageHouseholdScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const household = useActiveHousehold();
  const me = useSessionStore((s) => s.user?.id);
  const members = useHouseholdStore((s) => s.members);
  const loading = useHouseholdStore((s) => s.loading);
  const store = useHouseholdStore.getState;

  const [editingName, setEditingName] = useState(false);
  const [name, setName] = useState(household?.name ?? '');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    void store().refreshMembers().catch(() => undefined);
  }, [household?.id, store]);

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(t);
  }, [copied]);

  if (!household) {
    return (
      <View style={{ flex: 1, padding: layout.screenPaddingX, gap: spacing.lg, justifyContent: 'center' }}>
        <InlineMessage tone="info" message="You’re not in a household right now." />
        <Button label="Create household" onPress={() => router.replace('/household/create')} fullWidth />
        <Button label="Join with code" variant="secondary" onPress={() => router.replace('/household/join')} fullWidth />
      </View>
    );
  }

  const canManage = household.myRole === 'owner' || household.myRole === 'admin';
  const isOwner = household.myRole === 'owner';

  const withBusy = async (fn: () => Promise<void>, failTitle: string) => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      Alert.alert(failTitle, errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const copyCode = async () => {
    await Clipboard.setStringAsync(household.invite_code);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    setCopied(true);
  };

  const shareInvite = () => {
    Share.share({ message: inviteMessage(household), title: `Join ${household.name}` }).catch(() => undefined);
  };

  const regenerate = () => {
    Alert.alert('Create a new invite code?', 'The current code and any links already sent will stop working.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'New code', onPress: () => void withBusy(() => store().regenerateInviteCode(), 'Couldn’t change the code') },
    ]);
  };

  const saveName = () =>
    void withBusy(async () => {
      await store().rename(household.id, name);
      setEditingName(false);
    }, 'Couldn’t rename');

  const memberActions = (m: HouseholdMember) => {
    const memberName = m.profile?.full_name || m.profile?.email || 'this member';
    const buttons: { text: string; style?: 'cancel' | 'destructive'; onPress?: () => void }[] = [];
    if (isOwner && m.role !== 'owner') {
      if (m.role === 'member') buttons.push({ text: 'Make admin', onPress: () => void withBusy(() => store().setMemberRole(m.user_id, 'admin'), 'Couldn’t change role') });
      if (m.role === 'admin') buttons.push({ text: 'Make member', onPress: () => void withBusy(() => store().setMemberRole(m.user_id, 'member'), 'Couldn’t change role') });
      buttons.push({
        text: 'Make co-owner',
        onPress: () => void withBusy(() => store().setMemberRole(m.user_id, 'owner'), 'Couldn’t change role'),
      });
    }
    if (canManage && m.role !== 'owner') {
      buttons.push({
        text: 'Remove from household',
        style: 'destructive',
        onPress: () =>
          Alert.alert(`Remove ${memberName}?`, 'Their shared entries stay in the household history.', [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Remove', style: 'destructive', onPress: () => void withBusy(() => store().removeMember(m.user_id), 'Couldn’t remove') },
          ]),
      });
    }
    if (buttons.length === 0) return;
    buttons.push({ text: 'Cancel', style: 'cancel' });
    Alert.alert(memberName, ROLE_LABEL[m.role], buttons);
  };

  const leave = () => {
    const soleMember = household.memberCount <= 1;
    Alert.alert(
      soleMember ? `Delete ${household.name}?` : `Leave ${household.name}?`,
      soleMember
        ? 'You’re the only member, so the household will be deleted. Your entries stay in your personal ledger.'
        : 'You’ll stop seeing family entries. Entries you shared stay visible to the family.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: soleMember ? 'Delete' : 'Leave',
          style: 'destructive',
          onPress: () =>
            void withBusy(async () => {
              await store().leave(household.id);
              router.back();
            }, 'Couldn’t leave'),
        },
      ],
    );
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ padding: layout.screenPaddingX, paddingBottom: insets.bottom + spacing.huge, gap: spacing.xxl }}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void store().refresh()} tintColor={colors.accent} />}
      keyboardShouldPersistTaps="handled"
    >
      {/* Name */}
      {editingName ? (
        <View style={{ gap: spacing.md }}>
          <TextField label="Household name" value={name} onChangeText={setName} maxLength={80} autoFocus returnKeyType="done" onSubmitEditing={saveName} />
          <View style={{ flexDirection: 'row', gap: spacing.md }}>
            <Button label="Cancel" variant="secondary" size="md" onPress={() => setEditingName(false)} style={{ flex: 1 }} />
            <Button label="Save" size="md" onPress={saveName} loading={busy} disabled={!name.trim()} style={{ flex: 1 }} />
          </View>
        </View>
      ) : (
        <View style={{ gap: spacing.xs }}>
          <Text variant="h1">{household.name}</Text>
          <View style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}>
            <Text variant="callout" color="textSecondary">
              You’re {household.myRole === 'admin' ? 'an' : 'the'} {ROLE_LABEL[household.myRole].toLowerCase()}
            </Text>
            {canManage ? (
              <Pressable
                onPress={() => {
                  setName(household.name);
                  setEditingName(true);
                }}
                hitSlop={layout.hitSlop}
                accessibilityRole="button"
              >
                <Text variant="subhead" color="accent">
                  Rename
                </Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      )}

      {/* Invite */}
      <Card glass elevated padding="xl">
        <View style={{ gap: spacing.lg }}>
          <View style={{ gap: spacing.xs }}>
            <Text variant="overline" color="textSecondary">
              Invite code
            </Text>
            <Pressable onPress={() => void copyCode()} accessibilityRole="button" accessibilityLabel={`Invite code ${formatInviteCode(household.invite_code)}. Tap to copy.`}>
              <Text style={{ fontSize: 34, lineHeight: 40, fontWeight: '700', letterSpacing: 4, color: colors.textPrimary, fontVariant: ['tabular-nums'] }}>
                {formatInviteCode(household.invite_code)}
              </Text>
            </Pressable>
            <Text variant="caption" color={copied ? 'success' : 'textTertiary'}>
              {copied ? 'Copied to clipboard' : 'Family members enter this in Profile → Join with invite code.'}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', gap: spacing.md }}>
            <Button label="Share invite" size="md" icon={<Share2 size={18} color={colors.textOnAccent} />} onPress={shareInvite} style={{ flex: 1 }} />
            <Button
              label="Copy"
              size="md"
              variant="secondary"
              icon={<Copy size={18} color={colors.textPrimary} />}
              onPress={() => void copyCode()}
              style={{ flex: 1 }}
            />
          </View>
          {canManage ? (
            <Pressable onPress={regenerate} disabled={busy} accessibilityRole="button" style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center', alignSelf: 'center' }}>
              <RefreshCw size={14} color={colors.textSecondary} />
              <Text variant="caption" color="textSecondary">
                Generate a new code
              </Text>
            </Pressable>
          ) : null}
        </View>
      </Card>

      {/* Members */}
      <View style={{ gap: spacing.sm }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginHorizontal: spacing.xs }}>
          <Text variant="overline" color="textSecondary">
            Members · {members.length || household.memberCount}
          </Text>
          {busy ? <ActivityIndicator size="small" color={colors.accent} /> : null}
        </View>
        <Card padding="none">
          {members.map((m, i) => {
            const memberName = m.profile?.full_name || m.profile?.email?.split('@')[0] || 'Member';
            const isMe = m.user_id === me;
            const actionable = !isMe && canManage && m.role !== 'owner';
            return (
              <Pressable
                key={m.user_id}
                disabled={!actionable}
                onPress={() => memberActions(m)}
                accessibilityRole={actionable ? 'button' : undefined}
                accessibilityLabel={`${memberName}, ${ROLE_LABEL[m.role]}`}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing.md,
                  paddingHorizontal: spacing.lg,
                  paddingVertical: spacing.md,
                  borderBottomWidth: i === members.length - 1 ? 0 : 1,
                  borderBottomColor: colors.divider,
                  backgroundColor: pressed ? colors.surfacePressed : 'transparent',
                })}
              >
                <Avatar name={memberName} uri={m.profile?.avatar_url} size={40} />
                <View style={{ flex: 1 }}>
                  <Text variant="callout" numberOfLines={1}>
                    {memberName}
                    {isMe ? ' (you)' : ''}
                  </Text>
                  {m.profile?.email ? (
                    <Text variant="caption" color="textSecondary" numberOfLines={1}>
                      {m.profile.email}
                    </Text>
                  ) : null}
                </View>
                <View
                  style={{
                    paddingHorizontal: spacing.sm,
                    paddingVertical: 3,
                    borderRadius: radii.pill,
                    backgroundColor: m.role === 'member' ? colors.surfaceMuted : colors.accentMuted,
                  }}
                >
                  <Text variant="caption" color={m.role === 'member' ? 'textSecondary' : 'accent'}>
                    {ROLE_LABEL[m.role]}
                  </Text>
                </View>
              </Pressable>
            );
          })}
          {members.length === 0 ? (
            <View style={{ padding: spacing.xl, alignItems: 'center' }}>
              <ActivityIndicator color={colors.accent} />
            </View>
          ) : null}
        </Card>
      </View>

      <Card padding="none">
        <ListRow
          title={household.memberCount <= 1 ? 'Delete household' : 'Leave household'}
          icon={<DoorOpen size={18} color={colors.danger} />}
          iconBackground={colors.debitSurface}
          destructive
          onPress={leave}
          disabled={busy}
          isLast
        />
      </Card>
    </ScrollView>
  );
}
