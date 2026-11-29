/**
 * Design-system sheet (dev builds: Profile → Design system preview) so tokens
 * can be reviewed on a device in both themes.
 */
import { Fuel, Pill, ShoppingCart, Utensils, Wallet, Zap, Home as HomeIcon, Moon, Sun } from 'lucide-react-native';
import { View } from 'react-native';

import { Button, Card, Money, Screen, Text } from '@/components/ui';
import { env, missingRequiredEnv } from '@/lib/env';
import { radii, spacing, useTheme, useThemeContext, type CategoryHue } from '@/theme';

const SAMPLE_BADGES: { label: string; hue: CategoryHue; Icon: typeof Fuel }[] = [
  { label: 'Fuel', hue: 'amber', Icon: Fuel },
  { label: 'Medication', hue: 'emerald', Icon: Pill },
  { label: 'Groceries', hue: 'blue', Icon: ShoppingCart },
  { label: 'Dining', hue: 'coral', Icon: Utensils },
  { label: 'Utilities', hue: 'purple', Icon: Zap },
  { label: 'Rent', hue: 'indigo', Icon: HomeIcon },
  { label: 'Salary', hue: 'green', Icon: Wallet },
];

export default function DesignSystemPreview() {
  const theme = useTheme();
  const { setPreference } = useThemeContext();
  const missing = missingRequiredEnv();

  return (
    <Screen edges={['bottom']}>
      <View style={{ gap: spacing.xxl }}>
        <View style={{ gap: spacing.xs }}>
          <Text variant="overline" color="textSecondary">
            Design system
          </Text>
          <Text variant="h1">{env.appName}</Text>
        </View>

        {missing.length > 0 && (
          <Card style={{ borderColor: theme.colors.warning }}>
            <Text variant="bodyStrong" color="warning">
              Supabase not configured
            </Text>
            <Text variant="caption" color="textSecondary" style={{ marginTop: spacing.xs }}>
              Copy .env.example to .env and set {missing.join(', ')}.
            </Text>
          </Card>
        )}

        <Card glass elevated padding="xxl">
          <Text variant="overline" color="textSecondary">
            Net balance
          </Text>
          <Money amount={12480.5} size="display" style={{ marginTop: spacing.sm }} />
          <View style={{ flexDirection: 'row', gap: spacing.xl, marginTop: spacing.lg }}>
            <View>
              <Text variant="caption" color="textSecondary">
                Salary credited
              </Text>
              <Money amount={4500} type="credit" size="title" />
            </View>
            <View>
              <Text variant="caption" color="textSecondary">
                Debit spent
              </Text>
              <Money amount={1832.27} type="debit" size="title" />
            </View>
          </View>
        </Card>

        <View style={{ gap: spacing.md }}>
          <Text variant="h3">Category badges</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}>
            {SAMPLE_BADGES.map(({ label, hue, Icon }) => {
              const c = theme.colors.category[hue];
              return (
                <View key={label} style={{ alignItems: 'center', gap: spacing.xs, width: 72 }}>
                  <View
                    style={{
                      width: 48,
                      height: 48,
                      borderRadius: radii.md,
                      backgroundColor: c.background,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Icon size={22} color={c.foreground} strokeWidth={2.2} />
                  </View>
                  <Text variant="caption" color="textSecondary" numberOfLines={1}>
                    {label}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>

        <View style={{ gap: spacing.md }}>
          <Text variant="h3">Ledger alignment</Text>
          <Card padding="none">
            {[
              { m: "Sam's Club", a: 50, t: 'debit' as const },
              { m: 'Acme Corp', a: 4500, t: 'credit' as const },
              { m: 'CVS Pharmacy', a: 18.4, t: 'debit' as const },
              { m: 'Shell', a: 1211.07, t: 'debit' as const },
            ].map((row, i) => (
              <View
                key={row.m}
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  paddingHorizontal: spacing.lg,
                  paddingVertical: spacing.md,
                  borderTopWidth: i === 0 ? 0 : 1,
                  borderTopColor: theme.colors.divider,
                }}
              >
                <Text variant="callout">{row.m}</Text>
                <Money amount={row.a} type={row.t} />
              </View>
            ))}
          </Card>
        </View>

        <View style={{ gap: spacing.md }}>
          <Button label="Primary action" onPress={() => undefined} fullWidth />
          <View style={{ flexDirection: 'row', gap: spacing.md }}>
            <Button label="Add income" variant="credit" onPress={() => undefined} style={{ flex: 1 }} />
            <Button label="Add expense" variant="debit" onPress={() => undefined} style={{ flex: 1 }} />
          </View>
          <Button
            label={theme.isDark ? 'Switch to light' : 'Switch to dark'}
            variant="secondary"
            icon={
              theme.isDark ? (
                <Sun size={18} color={theme.colors.textPrimary} />
              ) : (
                <Moon size={18} color={theme.colors.textPrimary} />
              )
            }
            onPress={() => setPreference(theme.isDark ? 'light' : 'dark')}
            fullWidth
          />
        </View>
      </View>
    </Screen>
  );
}
