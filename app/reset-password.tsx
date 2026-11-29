import { router } from 'expo-router';

import { AuthScaffold } from '@/components/auth/AuthScaffold';
import { NewPasswordForm } from '@/components/auth/NewPasswordForm';
import { Button } from '@/components/ui';
import { signOut } from '@/services/auth';
import { useSessionStore } from '@/stores/sessionStore';

/**
 * Shown after a password-reset link or code. The recovery session is a real
 * session, so the root layout only exposes this screen until a new password
 * is saved (or the user backs out and signs out).
 */
export default function ResetPasswordScreen() {
  const setPasswordRecovery = useSessionStore((s) => s.setPasswordRecovery);

  return (
    <AuthScaffold title="Set a new password" subtitle="Choose a new password for your account.">
      <NewPasswordForm
        submitLabel="Save and continue"
        onDone={() => {
          setPasswordRecovery(false);
          router.replace('/');
        }}
      />
      <Button label="Cancel and sign out" variant="ghost" onPress={() => void signOut().catch(() => undefined)} />
    </AuthScaffold>
  );
}
