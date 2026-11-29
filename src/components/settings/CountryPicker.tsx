import * as Haptics from 'expo-haptics';
import { Check, Search } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, View, type ListRenderItem } from 'react-native';

import { TextField } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { countriesForPicker, flagEmoji, type Country } from '@/constants/countries';
import { getCurrency } from '@/constants/currencies';
import { radii, spacing, useTheme } from '@/theme';

export interface CountryPickerProps {
  value: string | null;
  onChange: (country: Country) => void;
  /** Country to list first (e.g. from the device region). */
  suggested?: string | null;
  header?: React.ReactElement;
  footer?: React.ReactElement;
  contentPaddingBottom?: number;
}

/** Searchable country list; each row shows the currency it implies. */
export function CountryPicker({ value, onChange, suggested, header, footer, contentPaddingBottom = spacing.huge }: CountryPickerProps) {
  const { colors } = useTheme();
  const [query, setQuery] = useState('');
  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    const all = countriesForPicker(suggested ?? value);
    if (!q) return all;
    return all.filter((c) => c.name.toLowerCase().includes(q) || c.currency.toLowerCase().includes(q) || c.code.toLowerCase() === q);
  }, [query, suggested, value]);

  const renderItem: ListRenderItem<Country> = ({ item }) => {
    const selected = item.code === value;
    const currency = getCurrency(item.currency);
    return (
      <Pressable
        onPress={() => {
          Haptics.selectionAsync().catch(() => undefined);
          onChange(item);
        }}
        accessibilityRole="radio"
        accessibilityState={{ selected }}
        accessibilityLabel={`${item.name}, ${currency.name}`}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.md,
          padding: spacing.md,
          borderRadius: radii.md,
          borderWidth: selected ? 1.5 : 1,
          borderColor: selected ? colors.accent : colors.border,
          backgroundColor: pressed ? colors.surfacePressed : colors.surface,
        })}
      >
        <Text style={{ fontSize: 26 }}>{flagEmoji(item.code)}</Text>
        <View style={{ flex: 1 }}>
          <Text variant="callout">{item.name}</Text>
          <Text variant="caption" color="textSecondary">
            {currency.name} · {currency.code} {currency.symbol !== currency.code ? currency.symbol : ''}
          </Text>
        </View>
        {selected ? <Check size={20} color={colors.accent} /> : null}
      </Pressable>
    );
  };

  return (
    <FlatList
      data={items}
      keyExtractor={(c) => c.code}
      renderItem={renderItem}
      keyboardShouldPersistTaps="handled"
      ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
      contentContainerStyle={{ paddingBottom: contentPaddingBottom }}
      ListHeaderComponent={
        <View style={{ gap: spacing.lg, marginBottom: spacing.lg }}>
          {header}
          <TextField
            label="Search countries"
            value={query}
            onChangeText={setQuery}
            placeholder="Country or currency"
            autoCorrect={false}
            leading={<Search size={18} color={colors.textTertiary} />}
          />
        </View>
      }
      ListFooterComponent={footer}
      ListEmptyComponent={
        <Text variant="callout" color="textSecondary" align="center" style={{ marginTop: spacing.xl }}>
          No country matches “{query}”.
        </Text>
      }
    />
  );
}
