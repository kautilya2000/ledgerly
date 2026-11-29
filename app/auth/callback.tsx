import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { AuthScaffold } from '@/components/auth/AuthScaffold';
import { Button, InlineMessage, Text } from '@/components/ui';
import { completeAuthFromUrl } from '@/services/auth';
import { toAppError } from '@/services/errors';
import { useSessionStore } from '@/stores/sessionStore';
import { spacing, useTheme } from '@/theme';

/**
 * Landing route for ledgerly://auth/callback — email confirmation and
 * password-reset links. Exchanges the link's code for a session; the root
 * layout's route guards then show the app (or "Set new password").
 */
export default function AuthCallbackScreen() {
  const { colors } = useTheme();
  const url = Linking.useLinkingURL();
  const handled = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const status = useSessionStore((s) => s.status);

  useEffect(() => {
    if (!url || handled.current) return;
    handled.current = true;
    completeAuthFromUrl(url)
      .then((session) => {
        if (!session && useSessionStore.getState().status !== 'signedIn') {
          setError('This link is missing its sign-in code. Request a new email and try again.');
          return;
        }
        router.replace('/');
      })
      .catch((e: unknown) => setError(toAppError(e).message));
  }, [url]);

  if (error) {
    return (
      <AuthScaffold title="Link didn’t work" subtitle="Email links expire after a while and only work once.">
        <InlineMessage tone="error" message={error} />
        <Button
          label={status === 'signedIn' ? 'Continue' : 'Back to sign in'}
          onPress={() => router.replace(status === 'signedIn' ? '/' : '/sign-in')}
          fullWidth
        />
      </AuthScaffold>
    );
  }

  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.lg, backgroundColor: colors.background }}>
      <ActivityIndicator color={colors.accent} size="large" />
      <Text variant="callout" color="textSecondary">
        Signing you in…
      </Text>
    </View>
  );
}
