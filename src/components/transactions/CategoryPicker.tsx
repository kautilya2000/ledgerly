import * as Haptics from 'expo-haptics';
import { Sparkles } from 'lucide-react-native';
import { Pressable, View } from 'react-native';

import { CategoryBadge } from '@/components/category/CategoryIconEngine';
import { resolveCategoryVisual } from '@/domain/categoryEngine';
import { radii, spacing, useTheme } from '@/theme';
import type { TransactionType } from '@/types/database';
import type { Category } from '@/types/domain';

import { Text } from '../ui/Text';

export interface CategoryPickerProps {
  categories: Category[];
  type: TransactionType;
  value: string;
  onChange: (slug: string) => void;
  /** Slug chosen automatically from the merchant — shows a sparkle until the user picks. */
  suggested?: string | null;
}

/** 4-column grid of category badges. */
export function CategoryPicker({ categories, type, value, onChange, suggested }: CategoryPickerProps) {
  const { colors } = useTheme();
  const items = categories.filter((c) => c.type === type);

  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -spacing.xs }} accessibilityRole="radiogroup">
      {items.map((c) => {
        const selected = c.slug === value;
        const visual = resolveCategoryVisual({
          type,
          categorySlug: c.slug,
          categoryName: c.name,
          categoryIcon: c.icon,
          categoryColor: c.color,
        });
        const tint = colors.category[visual.hue].solid;
        return (
          <View key={c.id} style={{ width: '25%', padding: spacing.xs }}>
            <Pressable
              onPress={() => {
                Haptics.selectionAsync().catch(() => undefined);
                onChange(c.slug);
              }}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={c.name}
              style={({ pressed }) => ({
                alignItems: 'center',
                gap: spacing.xs,
                paddingVertical: spacing.sm,
                borderRadius: radii.md,
                borderWidth: 1.5,
                borderColor: selected ? tint : 'transparent',
                backgroundColor: pressed || selected ? colors.surfaceMuted : 'transparent',
              })}
            >
              <View>
                <CategoryBadge visual={visual} size={40} />
                {selected && suggested === c.slug ? (
                  <View
                    style={{
                      position: 'absolute',
                      top: -4,
                      right: -6,
                      backgroundColor: colors.accent,
                      borderRadius: radii.pill,
                      padding: 2,
                    }}
                  >
                    <Sparkles size={10} color={colors.textOnAccent} />
                  </View>
                ) : null}
              </View>
              <Text variant="caption" color={selected ? 'textPrimary' : 'textSecondary'} numberOfLines={1} style={{ paddingHorizontal: 2 }}>
                {c.name.replace(' & Bills', '').replace(' & Housing', '')}
              </Text>
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}
