import { Lock } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { View } from 'react-native';

import { Button, InlineMessage, TextField, type TextInputHandle } from '@/components/ui';
import { useAsyncAction } from '@/hooks/useAsyncAction';
import { updatePassword } from '@/services/auth';
import { spacing, useTheme } from '@/theme';
import { newPasswordSchema, validate, type FieldErrors } from '@/utils/validation';

import { PasswordStrengthMeter } from './PasswordStrengthMeter';

type Values = { password: string; confirmPassword: string };

export function NewPasswordForm({ onDone, submitLabel = 'Save password' }: { onDone: () => void; submitLabel?: string }) {
  const { colors } = useTheme();
  const confirmRef = useRef<TextInputHandle>(null);
  const [values, setValues] = useState<Values>({ password: '', confirmPassword: '' });
  const [fieldErrors, setFieldErrors] = useState<FieldErrors<Values>>({});
  const save = useAsyncAction(async (password: string) => {
    await updatePassword(password);
    onDone();
  });

  const set = (key: keyof Values) => (text: string) => {
    setValues((v) => ({ ...v, [key]: text }));
    if (fieldErrors[key]) setFieldErrors((e) => ({ ...e, [key]: undefined }));
  };

  const submit = () => {
    const result = validate(newPasswordSchema, values);
    if (!result.ok) {
      setFieldErrors(result.errors);
      return;
    }
    void save.run(result.data.password);
  };

  return (
    <View style={{ gap: spacing.lg }}>
      {save.error ? <InlineMessage tone="error" message={save.error.message} /> : null}
      <TextField
        label="New password"
        value={values.password}
        onChangeText={set('password')}
        error={fieldErrors.password}
        hint="At least 8 characters, with a letter and a number."
        password
        autoFocus
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="next"
        onSubmitEditing={() => confirmRef.current?.focus()}
        leading={<Lock size={18} color={colors.textTertiary} />}
      />
      <PasswordStrengthMeter password={values.password} />
      <TextField
        ref={confirmRef}
        label="Confirm new password"
        value={values.confirmPassword}
        onChangeText={set('confirmPassword')}
        error={fieldErrors.confirmPassword}
        password
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="go"
        onSubmitEditing={submit}
        leading={<Lock size={18} color={colors.textTertiary} />}
      />
      <Button label={submitLabel} onPress={submit} loading={save.loading} fullWidth />
    </View>
  );
}
