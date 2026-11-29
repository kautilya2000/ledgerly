import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { Ticket } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { Button, InlineMessage, Screen, Text, TextField } from '@/components/ui';
import { useAsyncAction } from '@/hooks/useAsyncAction';
import { formatInviteCode, isValidInviteCode, normalizeInviteCode } from '@/services/households';
import { useHouseholdStore } from '@/stores/householdStore';
import { spacing, useTheme } from '@/theme';

export default function JoinHouseholdScreen() {
  const { colors } = useTheme();
  const joinHousehold = useHouseholdStore((s) => s.join);
  const [code, setCode] = useState('');
  const normalized = normalizeInviteCode(code);

  const join = useAsyncAction(async () => {
    await joinHousehold(normalized);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    router.replace('/household/manage');
  });

  return (
    <Screen edges={['bottom']}>
      <View style={{ gap: spacing.xl, paddingTop: spacing.xl }}>
        <Text variant="callout" color="textSecondary">
          Ask a family member for the invite code shown in their Profile → Family screen, or tap the invite link they sent you.
        </Text>
        {join.error ? <InlineMessage tone="error" message={join.error.message} /> : null}
        <TextField
          label="Invite code"
          value={formatInviteCode(code)}
          onChangeText={(t) => setCode(normalizeInviteCode(t).slice(0, 8))}
          placeholder="ABCD-2345"
          autoCapitalize="characters"
          autoCorrect={false}
          autoComplete="off"
          maxLength={9}
          autoFocus
          returnKeyType="join"
          onSubmitEditing={() => isValidInviteCode(normalized) && void join.run()}
          leading={<Ticket size={18} color={colors.textTertiary} />}
        />
        <Button
          label="Join household"
          onPress={() => void join.run()}
          loading={join.loading}
          disabled={!isValidInviteCode(normalized)}
          fullWidth
        />
      </View>
    </Screen>
  );
}
