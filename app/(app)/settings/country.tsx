import { router } from 'expo-router';
import { Alert, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CountryPicker } from '@/components/settings/CountryPicker';
import { Text } from '@/components/ui';
import { getCurrency } from '@/constants/currencies';
import { toAppError } from '@/services/errors';
import { useLedgerStore } from '@/stores/ledgerStore';
import { useSessionStore } from '@/stores/sessionStore';
import { layout, spacing, useTheme } from '@/theme';

/** Profile → Country: changing it changes your currency for new entries. */
export default function CountryScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const profile = useSessionStore((s) => s.profile);
  const updateProfile = useSessionStore((s) => s.updateProfile);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background, paddingHorizontal: layout.screenPaddingX, paddingTop: spacing.lg }}>
      <CountryPicker
        value={profile?.country ?? null}
        contentPaddingBottom={insets.bottom + spacing.huge}
        header={
          <Text variant="caption" color="textSecondary">
            Your country sets your currency and how numbers are written. Entries you already logged keep the currency they were recorded in.
          </Text>
        }
        onChange={(country) => {
          if (country.code === profile?.country) return;
          const apply = () =>
            updateProfile({ country: country.code, currency: country.currency })
              .then(() => {
                useLedgerStore.getState().invalidate();
                router.back();
              })
              .catch((e: unknown) => Alert.alert('Couldn’t change country', toAppError(e).message));

          if (profile?.currency && profile.currency !== country.currency) {
            const next = getCurrency(country.currency);
            Alert.alert(
              `Switch to ${next.name}?`,
              `New entries will be in ${next.code}. Past entries stay in ${profile.currency}, so your personal totals will mix both until you start fresh.`,
              [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Switch', onPress: () => void apply() },
              ],
            );
          } else {
            void apply();
          }
        }}
      />
    </View>
  );
}
