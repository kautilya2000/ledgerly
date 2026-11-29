import { router } from 'expo-router';
import { Lock, Mail, User } from 'lucide-react-native';
import { useRef, useState } from 'react';

import { AuthScaffold, FooterLink, OrDivider } from '@/components/auth/AuthScaffold';
import { GoogleButton } from '@/components/auth/GoogleButton';
import { PasswordStrengthMeter } from '@/components/auth/PasswordStrengthMeter';
import { Button, InlineMessage, Text, TextField, type TextInputHandle } from '@/components/ui';
import { useAsyncAction } from '@/hooks/useAsyncAction';
import { isGoogleSignInConfigured } from '@/lib/env';
import { signInWithGoogle, signUpWithEmail } from '@/services/auth';
import { useTheme } from '@/theme';
import { signUpSchema, validate, type FieldErrors } from '@/utils/validation';

type Values = { fullName: string; email: string; password: string; confirmPassword: string };

export default function SignUpScreen() {
  const { colors } = useTheme();
  const emailRef = useRef<TextInputHandle>(null);
  const passwordRef = useRef<TextInputHandle>(null);
  const confirmRef = useRef<TextInputHandle>(null);
  const [values, setValues] = useState<Values>({ fullName: '', email: '', password: '', confirmPassword: '' });
  const [fieldErrors, setFieldErrors] = useState<FieldErrors<Values>>({});

  const signUp = useAsyncAction(async (data: { fullName: string; email: string; password: string }) => {
    const { needsVerification } = await signUpWithEmail(data);
    // Without email confirmation the session arrives and the app opens by itself.
    if (needsVerification) {
      router.replace({ pathname: '/verify', params: { email: data.email, purpose: 'signup' } });
    }
  });
  const google = useAsyncAction(signInWithGoogle);
  const busy = signUp.loading || google.loading;
  const error = signUp.error ?? google.error;

  const set = (key: keyof Values) => (text: string) => {
    setValues((v) => ({ ...v, [key]: text }));
    if (fieldErrors[key]) setFieldErrors((e) => ({ ...e, [key]: undefined }));
  };

  const submit = () => {
    const result = validate(signUpSchema, values);
    if (!result.ok) {
      setFieldErrors(result.errors);
      return;
    }
    void signUp.run({ fullName: result.data.fullName, email: result.data.email, password: result.data.password });
  };

  return (
    <AuthScaffold
      title="Create account"
      subtitle="Track spending and salary, alone or with your family."
      showBack
      footer={<FooterLink prompt="Already have an account?" action="Sign in" onPress={() => router.replace('/sign-in')} />}
    >
      {error ? <InlineMessage tone="error" message={error.message} /> : null}

      {isGoogleSignInConfigured ? (
        <>
          <GoogleButton label="Sign up with Google" onPress={() => void google.run()} loading={google.loading} disabled={busy} />
          <OrDivider />
        </>
      ) : null}

      <TextField
        label="Full name"
        value={values.fullName}
        onChangeText={set('fullName')}
        error={fieldErrors.fullName}
        placeholder="Alex Morgan"
        autoComplete="name"
        textContentType="name"
        autoCapitalize="words"
        returnKeyType="next"
        onSubmitEditing={() => emailRef.current?.focus()}
        leading={<User size={18} color={colors.textTertiary} />}
      />
      <TextField
        ref={emailRef}
        label="Email"
        value={values.email}
        onChangeText={set('email')}
        error={fieldErrors.email}
        placeholder="you@example.com"
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        textContentType="emailAddress"
        returnKeyType="next"
        onSubmitEditing={() => passwordRef.current?.focus()}
        leading={<Mail size={18} color={colors.textTertiary} />}
      />
      <TextField
        ref={passwordRef}
        label="Password"
        value={values.password}
        onChangeText={set('password')}
        error={fieldErrors.password}
        hint="At least 8 characters, with a letter and a number."
        placeholder="Create a password"
        password
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="next"
        onSubmitEditing={() => confirmRef.current?.focus()}
        leading={<Lock size={18} color={colors.textTertiary} />}
      />
      <PasswordStrengthMeter password={values.password} />
      <TextField
        ref={confirmRef}
        label="Confirm password"
        value={values.confirmPassword}
        onChangeText={set('confirmPassword')}
        error={fieldErrors.confirmPassword}
        placeholder="Repeat your password"
        password
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="go"
        onSubmitEditing={submit}
        leading={<Lock size={18} color={colors.textTertiary} />}
      />

      <Button label="Create account" onPress={submit} loading={signUp.loading} disabled={busy} fullWidth />
      <Text variant="caption" color="textTertiary" align="center">
        We’ll email you a link and a 6-digit code to confirm your address.
      </Text>
    </AuthScaffold>
  );
}
