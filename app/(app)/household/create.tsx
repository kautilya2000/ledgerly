import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { Home } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { Button, InlineMessage, Screen, Text, TextField } from '@/components/ui';
import { getCurrency } from '@/constants/currencies';
import { useAsyncAction } from '@/hooks/useAsyncAction';
import { useHouseholdStore } from '@/stores/householdStore';
import { displayNameOf, useSessionStore } from '@/stores/sessionStore';
import { spacing, useTheme } from '@/theme';

export default function CreateHouseholdScreen() {
  const { colors } = useTheme();
  const profile = useSessionStore((s) => s.profile);
  const user = useSessionStore((s) => s.user);
  const createHousehold = useHouseholdStore((s) => s.create);
  const lastName = displayNameOf(profile, user).trim().split(/\s+/).slice(-1)[0];
  const [name, setName] = useState(lastName && lastName.length > 1 ? `The ${lastName} Family` : 'Our Family');
  const currency = getCurrency(profile?.currency);

  const create = useAsyncAction(async () => {
    await createHousehold(name, currency.code);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    router.replace('/household/manage');
  });

  return (
    <Screen edges={['bottom']}>
      <View style={{ gap: spacing.xl, paddingTop: spacing.xl }}>
        <Text variant="callout" color="textSecondary">
          A household is a shared space for your family. Entries you mark as shared appear in everyone’s Family view and in the
          household’s monthly statement. Personal entries stay private.
        </Text>
        {create.error ? <InlineMessage tone="error" message={create.error.message} /> : null}
        <TextField
          label="Household name"
          value={name}
          onChangeText={setName}
          maxLength={80}
          autoFocus
          selectTextOnFocus
          returnKeyType="done"
          onSubmitEditing={() => void create.run()}
          leading={<Home size={18} color={colors.textTertiary} />}
          hint={`Statements will use ${currency.code} (${currency.symbol}).`}
        />
        <Button label="Create household" onPress={() => void create.run()} loading={create.loading} disabled={!name.trim()} fullWidth />
      </View>
    </Screen>
  );
}
