import { router } from 'expo-router';
import { Lock, Mail } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Pressable } from 'react-native';

import { AuthScaffold, FooterLink, OrDivider } from '@/components/auth/AuthScaffold';
import { GoogleButton } from '@/components/auth/GoogleButton';
import { Button, InlineMessage, Text, TextField, type TextInputHandle } from '@/components/ui';
import { useAsyncAction } from '@/hooks/useAsyncAction';
import { isGoogleSignInConfigured } from '@/lib/env';
import { signInWithEmail, signInWithGoogle } from '@/services/auth';
import { layout, useTheme } from '@/theme';
import { signInSchema, validate, type FieldErrors } from '@/utils/validation';

type Values = { email: string; password: string };

export default function SignInScreen() {
  const { colors } = useTheme();
  const passwordRef = useRef<TextInputHandle>(null);
  const [values, setValues] = useState<Values>({ email: '', password: '' });
  const [fieldErrors, setFieldErrors] = useState<FieldErrors<Values>>({});

  const emailAction = useAsyncAction(signInWithEmail);
  const googleAction = useAsyncAction(signInWithGoogle);
  const busy = emailAction.loading || googleAction.loading;
  const error = emailAction.error ?? googleAction.error;

  const set = (key: keyof Values) => (text: string) => {
    setValues((v) => ({ ...v, [key]: text }));
    if (fieldErrors[key]) setFieldErrors((e) => ({ ...e, [key]: undefined }));
  };

  const submit = () => {
    const result = validate(signInSchema, values);
    if (!result.ok) {
      setFieldErrors(result.errors);
      return;
    }
    // On success the auth listener swaps to the app automatically.
    void emailAction.run(result.data.email, result.data.password);
  };

  return (
    <AuthScaffold
      title="Welcome back"
      subtitle="Sign in to see your balance, family spending and monthly statements."
      footer={<FooterLink prompt="New here?" action="Create an account" onPress={() => router.push('/sign-up')} />}
    >
      {error ? <InlineMessage tone="error" message={error.message} /> : null}
      {emailAction.error?.code === 'email_not_confirmed' ? (
        <Button
          label="Enter verification code"
          variant="secondary"
          onPress={() => router.push({ pathname: '/verify', params: { email: values.email.trim(), purpose: 'signup' } })}
        />
      ) : null}

      <TextField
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
        placeholder="Your password"
        password
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="go"
        onSubmitEditing={submit}
        leading={<Lock size={18} color={colors.textTertiary} />}
      />

      <Pressable
        onPress={() => router.push({ pathname: '/forgot-password', params: { email: values.email.trim() } })}
        accessibilityRole="link"
        hitSlop={layout.hitSlop}
        style={{ alignSelf: 'flex-end' }}
      >
        <Text variant="subhead" color="accent">
          Forgot password?
        </Text>
      </Pressable>

      <Button label="Sign in" onPress={submit} loading={emailAction.loading} disabled={busy} fullWidth />

      {isGoogleSignInConfigured ? (
        <>
          <OrDivider />
          <GoogleButton onPress={() => void googleAction.run()} loading={googleAction.loading} disabled={busy} />
        </>
      ) : null}
    </AuthScaffold>
  );
}
