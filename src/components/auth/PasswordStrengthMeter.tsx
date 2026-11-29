import { View } from 'react-native';

import { Text } from '@/components/ui';
import { radii, spacing, useTheme } from '@/theme';
import { passwordStrength } from '@/utils/validation';

const LABELS = ['Too weak', 'Weak', 'Fair', 'Good', 'Strong'] as const;

export function PasswordStrengthMeter({ password }: { password: string }) {
  const { colors } = useTheme();
  if (!password) return null;
  const score = passwordStrength(password);
  const tint = [colors.danger, colors.danger, colors.warning, colors.credit, colors.credit][score];

  return (
    <View style={{ gap: spacing.xs }} accessibilityLabel={`Password strength: ${LABELS[score]}`}>
      <View style={{ flexDirection: 'row', gap: spacing.xs }}>
        {[1, 2, 3, 4].map((step) => (
          <View
            key={step}
            style={{
              flex: 1,
              height: 4,
              borderRadius: radii.pill,
              backgroundColor: step <= score ? tint : colors.surfacePressed,
            }}
          />
        ))}
      </View>
      <Text variant="caption" color="textTertiary">
        {LABELS[score]}
      </Text>
    </View>
  );
}
