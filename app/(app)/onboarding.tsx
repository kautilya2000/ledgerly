import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BrandMark } from '@/components/auth/AuthScaffold';
import { CountryPicker } from '@/components/settings/CountryPicker';
import { Button, InlineMessage, Text } from '@/components/ui';
import { countryFromLocale, flagEmoji, getCountry } from '@/constants/countries';
import { getCurrency } from '@/constants/currencies';
import { env } from '@/lib/env';
import { toAppError } from '@/services/errors';
import { deviceLocale } from '@/services/speech';
import { displayNameOf, useSessionStore } from '@/stores/sessionStore';
import { useTourStore } from '@/stores/tourStore';
import { layout, spacing, useTheme } from '@/theme';

/**
 * First-run setup: pick your country, which sets your currency (US → USD,
 * Germany → EUR…). Shown once, right after the first sign-in; then the guided
 * tour starts on Home.
 */
export default function OnboardingScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const profile = useSessionStore((s) => s.profile);
  const user = useSessionStore((s) => s.user);
  const updateProfile = useSessionStore((s) => s.updateProfile);
  const suggested = countryFromLocale(deviceLocale());
  const [selected, setSelected] = useState<string | null>(profile?.country ?? suggested?.code ?? null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const country = getCountry(selected);
  const currency = country ? getCurrency(country.currency) : null;
  const firstName = displayNameOf(profile, user).split(' ')[0];

  const finish = async () => {
    if (!country) return;
    setSaving(true);
    setError(null);
    try {
      await updateProfile({ country: country.code, currency: country.currency });
      useTourStore.getState().requestStart();
      router.replace('/');
    } catch (e) {
      setError(toAppError(e).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: insets.top + spacing.lg }}>
      <View style={{ flex: 1, paddingHorizontal: layout.screenPaddingX }}>
        <CountryPicker
          value={selected}
          suggested={suggested?.code}
          onChange={(c) => setSelected(c.code)}
          contentPaddingBottom={spacing.xl}
          header={
            <View style={{ gap: spacing.lg }}>
              <BrandMark size={52} />
              <View style={{ gap: spacing.sm }}>
                <Text variant="h1" accessibilityRole="header">
                  Welcome{firstName ? `, ${firstName}` : ''}!
                </Text>
                <Text variant="body" color="textSecondary">
                  Where do you live? {env.appName} uses your country’s currency for your entries, balance and statements.
                </Text>
              </View>
              {error ? <InlineMessage tone="error" message={error} /> : null}
            </View>
          }
        />
      </View>
      <View
        style={{
          paddingHorizontal: layout.screenPaddingX,
          paddingTop: spacing.md,
          paddingBottom: insets.bottom + spacing.lg,
          borderTopWidth: 1,
          borderTopColor: colors.border,
          backgroundColor: colors.backgroundElevated,
          gap: spacing.sm,
        }}
      >
        <Text variant="caption" color="textSecondary" align="center">
          {country && currency
            ? `${flagEmoji(country.code)} ${country.name} · amounts in ${currency.name} (${currency.code})`
            : 'Choose your country to continue'}
        </Text>
        <Button label="Continue" onPress={() => void finish()} loading={saving} disabled={!country} fullWidth />
      </View>
    </View>
  );
}
