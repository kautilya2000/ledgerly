import { router, useLocalSearchParams } from 'expo-router';
import { KeyRound } from 'lucide-react-native';
import { useEffect, useState } from 'react';

import { AuthScaffold, FooterLink } from '@/components/auth/AuthScaffold';
import { Button, InlineMessage, Text, TextField } from '@/components/ui';
import { useAsyncAction } from '@/hooks/useAsyncAction';
import { resendSignupEmail, sendPasswordReset, verifyEmailCode, type OtpPurpose } from '@/services/auth';
import { useSessionStore } from '@/stores/sessionStore';
import { useTheme } from '@/theme';
import { otpSchema } from '@/utils/validation';

const RESEND_COOLDOWN_SECONDS = 60;

/**
 * "Check your inbox" screen for sign-up confirmation and password reset.
 * Users can tap the emailed link (handled by /auth/callback) or type the
 * 6-digit code here — the code also works when the email is opened on a
 * different device.
 */
export default function VerifyScreen() {
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ email?: string; purpose?: string }>();
  const email = params.email ?? '';
  const purpose: OtpPurpose = params.purpose === 'recovery' ? 'recovery' : 'signup';
  const setPasswordRecovery = useSessionStore((s) => s.setPasswordRecovery);

  const [code, setCode] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(RESEND_COOLDOWN_SECONDS);
  const [resent, setResent] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const verify = useAsyncAction(async (token: string) => {
    // Flag recovery *before* the session lands, so the router sends the user
    // to "Set new password" instead of the dashboard.
    if (purpose === 'recovery') setPasswordRecovery(true);
    try {
      await verifyEmailCode(email, token, purpose);
    } catch (error) {
      if (purpose === 'recovery') setPasswordRecovery(false);
      throw error;
    }
  });

  const resend = useAsyncAction(async () => {
    if (purpose === 'recovery') await sendPasswordReset(email);
    else await resendSignupEmail(email);
    setResent(true);
    setCooldown(RESEND_COOLDOWN_SECONDS);
  });

  const submit = (value = code) => {
    const parsed = otpSchema.safeParse(value);
    if (!parsed.success) {
      setFieldError(parsed.error.issues[0]?.message ?? 'Enter the 6-digit code');
      return;
    }
    void verify.run(parsed.data);
  };

  const error = verify.error ?? resend.error;

  return (
    <AuthScaffold
      title="Check your inbox"
      subtitle={
        purpose === 'recovery'
          ? `We sent a password reset email to ${email}. Tap the link, or enter the 6-digit code below.`
          : `We sent a confirmation email to ${email}. Tap the link, or enter the 6-digit code below.`
      }
      showBack
      footer={<FooterLink prompt="Wrong email?" action="Start over" onPress={() => router.replace('/sign-in')} />}
    >
      {error ? <InlineMessage tone="error" message={error.message} /> : null}
      {resent && !error ? <InlineMessage tone="success" message="Sent. Check your inbox (and spam folder)." /> : null}

      <TextField
        label="6-digit code"
        value={code}
        onChangeText={(t) => {
          const digits = t.replace(/\D/g, '').slice(0, 6);
          setCode(digits);
          setFieldError(null);
          if (digits.length === 6) submit(digits);
        }}
        error={fieldError}
        placeholder="123456"
        keyboardType="number-pad"
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        maxLength={6}
        autoFocus
        leading={<KeyRound size={18} color={colors.textTertiary} />}
      />
      <Button label="Verify" onPress={() => submit()} loading={verify.loading} fullWidth />
      <Button
        label={cooldown > 0 ? `Resend email in ${cooldown}s` : 'Resend email'}
        variant="ghost"
        onPress={() => void resend.run()}
        loading={resend.loading}
        disabled={cooldown > 0 || !email}
      />
      <Text variant="caption" color="textTertiary" align="center">
        Links must be opened on this phone. Codes work from any device.
      </Text>
    </AuthScaffold>
  );
}
