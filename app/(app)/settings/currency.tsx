import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { Check } from 'lucide-react-native';
import { Alert, FlatList, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/ui';
import { CURRENCIES, DEFAULT_CURRENCY } from '@/constants/currencies';
import { useSessionStore } from '@/stores/sessionStore';
import { layout, radii, spacing, useTheme } from '@/theme';
import { formatMoney } from '@/utils/currency';

export default function CurrencyScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const current = useSessionStore((s) => s.profile?.currency ?? DEFAULT_CURRENCY);
  const updateProfile = useSessionStore((s) => s.updateProfile);

  const choose = (code: string) => {
    if (code === current) return;
    Haptics.selectionAsync().catch(() => undefined);
    updateProfile({ currency: code })
      .then(() => router.back())
      .catch((e: Error) => Alert.alert('Couldn’t change currency', e.message));
  };

  return (
    <FlatList
      data={CURRENCIES}
      keyExtractor={(c) => c.code}
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={{ padding: layout.screenPaddingX, paddingBottom: insets.bottom + spacing.xxl }}
      ListHeaderComponent={
        <Text variant="caption" color="textSecondary" style={{ marginBottom: spacing.lg }}>
          Used for new entries and your personal statements. Existing entries keep the currency they were recorded in.
        </Text>
      }
      ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
      renderItem={({ item }) => {
        const selected = item.code === current;
        return (
          <Pressable
            onPress={() => choose(item.code)}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            accessibilityLabel={`${item.name}, ${item.code}`}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.md,
              padding: spacing.lg,
              borderRadius: radii.md,
              borderWidth: selected ? 1.5 : 1,
              borderColor: selected ? colors.accent : colors.border,
              backgroundColor: pressed ? colors.surfacePressed : colors.surface,
            })}
          >
            <View
              style={{
                width: 44,
                height: 44,
                borderRadius: radii.sm,
                backgroundColor: colors.surfaceMuted,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text variant="bodyStrong">{item.symbol}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text variant="callout">{item.name}</Text>
              <Text variant="caption" color="textSecondary">
                {item.code} · {formatMoney(1234.5, { currency: item.code })}
              </Text>
            </View>
            {selected ? <Check size={20} color={colors.accent} /> : null}
          </Pressable>
        );
      }}
    />
  );
}
