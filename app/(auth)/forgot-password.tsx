import { router, useLocalSearchParams } from 'expo-router';
import { Mail } from 'lucide-react-native';
import { useState } from 'react';

import { AuthScaffold } from '@/components/auth/AuthScaffold';
import { Button, InlineMessage, TextField } from '@/components/ui';
import { useAsyncAction } from '@/hooks/useAsyncAction';
import { sendPasswordReset } from '@/services/auth';
import { useTheme } from '@/theme';
import { emailSchema } from '@/utils/validation';

export default function ForgotPasswordScreen() {
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ email?: string }>();
  const [email, setEmail] = useState(params.email ?? '');
  const [fieldError, setFieldError] = useState<string | null>(null);

  const send = useAsyncAction(async (address: string) => {
    await sendPasswordReset(address);
    router.replace({ pathname: '/verify', params: { email: address, purpose: 'recovery' } });
  });

  const submit = () => {
    const parsed = emailSchema.safeParse(email);
    if (!parsed.success) {
      setFieldError(parsed.error.issues[0]?.message ?? 'Enter a valid email address');
      return;
    }
    void send.run(parsed.data);
  };

  return (
    <AuthScaffold
      title="Reset password"
      subtitle="Enter your account email. We’ll send a reset link and a 6-digit code."
      showBack
    >
      {send.error ? <InlineMessage tone="error" message={send.error.message} /> : null}
      <TextField
        label="Email"
        value={email}
        onChangeText={(t) => {
          setEmail(t);
          setFieldError(null);
        }}
        error={fieldError}
        placeholder="you@example.com"
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        textContentType="emailAddress"
        returnKeyType="send"
        onSubmitEditing={submit}
        autoFocus={!params.email}
        leading={<Mail size={18} color={colors.textTertiary} />}
      />
      <Button label="Send reset email" onPress={submit} loading={send.loading} fullWidth />
    </AuthScaffold>
  );
}
