import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { Alert, View } from 'react-native';

import { NewPasswordForm } from '@/components/auth/NewPasswordForm';
import { Screen, Text } from '@/components/ui';
import { spacing } from '@/theme';

export default function ChangePasswordScreen() {
  return (
    <Screen edges={['bottom']}>
      <View style={{ gap: spacing.xl, paddingTop: spacing.xl }}>
        <Text variant="callout" color="textSecondary">
          Your other devices stay signed in. Use the new password next time you sign in.
        </Text>
        <NewPasswordForm
          onDone={() => {
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
            Alert.alert('Password updated', 'Your new password is saved.');
            router.back();
          }}
        />
      </View>
    </Screen>
  );
}
