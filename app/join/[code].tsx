import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { Users } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { AuthScaffold } from '@/components/auth/AuthScaffold';
import { Button, Card, InlineMessage, Text } from '@/components/ui';
import { useAsyncAction } from '@/hooks/useAsyncAction';
import { formatInviteCode, isValidInviteCode, normalizeInviteCode } from '@/services/households';
import { useHouseholdStore } from '@/stores/householdStore';
import { useSessionStore } from '@/stores/sessionStore';
import { radii, spacing, useTheme } from '@/theme';

/** Deep link target for family invites: ledgerly://join/ABCD2345 */
export default function JoinHouseholdLinkScreen() {
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ code: string }>();
  const code = normalizeInviteCode(params.code ?? '');
  const valid = isValidInviteCode(code);

  const status = useSessionStore((s) => s.status);
  const setPendingInviteCode = useSessionStore((s) => s.setPendingInviteCode);
  const joinHousehold = useHouseholdStore((s) => s.join);
  const [joinedName, setJoinedName] = useState<string | null>(null);

  const join = useAsyncAction(async () => {
    const name = await joinHousehold(code);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    setJoinedName(name);
  });

  const goHome = () => router.replace('/');

  if (!valid) {
    return (
      <AuthScaffold title="Invalid invite" subtitle="This invite link looks incomplete. Ask for a new one.">
        <Button label="Continue" onPress={goHome} fullWidth />
      </AuthScaffold>
    );
  }

  if (joinedName) {
    return (
      <AuthScaffold title="You’re in!" subtitle={`You joined “${joinedName}”. Switch to the Family view on Home to see shared spending.`}>
        <Button label="Go to dashboard" onPress={goHome} fullWidth />
      </AuthScaffold>
    );
  }

  return (
    <AuthScaffold title="Family invite" subtitle="You’ve been invited to share a household budget.">
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <View
            style={{
              width: 44,
              height: 44,
              borderRadius: radii.md,
              backgroundColor: colors.accentMuted,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Users size={22} color={colors.accent} />
          </View>
          <View style={{ gap: 2 }}>
            <Text variant="caption" color="textSecondary">
              Invite code
            </Text>
            <Text variant="h3" style={{ letterSpacing: 2, fontVariant: ['tabular-nums'] }}>
              {formatInviteCode(code)}
            </Text>
          </View>
        </View>
      </Card>

      {join.error ? <InlineMessage tone="error" message={join.error.message} /> : null}

      {status === 'signedIn' ? (
        <>
          <Text variant="caption" color="textSecondary">
            Joining lets family members see entries you choose to share, and you’ll see theirs. Personal entries stay private.
          </Text>
          <Button label="Join household" onPress={() => void join.run()} loading={join.loading} fullWidth />
          <Button label="Not now" variant="ghost" onPress={goHome} />
        </>
      ) : (
        <>
          <Text variant="caption" color="textSecondary">
            Sign in or create an account first. We’ll bring you back here to finish joining.
          </Text>
          <Button
            label="Sign in to join"
            onPress={() => {
              setPendingInviteCode(code);
              router.replace('/sign-in');
            }}
            fullWidth
          />
        </>
      )}
    </AuthScaffold>
  );
}
