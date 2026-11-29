import { router } from 'expo-router';
import { User } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { Button, InlineMessage, Screen, TextField } from '@/components/ui';
import { useAsyncAction } from '@/hooks/useAsyncAction';
import { AppError } from '@/services/errors';
import { displayNameOf, useSessionStore } from '@/stores/sessionStore';
import { spacing, useTheme } from '@/theme';

export default function EditProfileScreen() {
  const { colors } = useTheme();
  const profile = useSessionStore((s) => s.profile);
  const user = useSessionStore((s) => s.user);
  const updateProfile = useSessionStore((s) => s.updateProfile);
  const [fullName, setFullName] = useState(displayNameOf(profile, user));

  const save = useAsyncAction(async () => {
    const trimmed = fullName.trim();
    if (!trimmed) throw new AppError('validation', 'Enter your name.');
    await updateProfile({ full_name: trimmed });
    router.back();
  });

  return (
    <Screen edges={['bottom']}>
      <View style={{ gap: spacing.xl, paddingTop: spacing.xl }}>
        {save.error ? <InlineMessage tone="error" message={save.error.message} /> : null}
        <TextField
          label="Full name"
          value={fullName}
          onChangeText={setFullName}
          maxLength={80}
          autoFocus
          autoCapitalize="words"
          autoComplete="name"
          textContentType="name"
          returnKeyType="done"
          onSubmitEditing={() => void save.run()}
          hint="Shown to family members and on your monthly statements."
          leading={<User size={18} color={colors.textTertiary} />}
        />
        <Button label="Save" onPress={() => void save.run()} loading={save.loading} fullWidth />
      </View>
    </Screen>
  );
}
