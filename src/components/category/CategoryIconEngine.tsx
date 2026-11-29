import { Image } from 'expo-image';
import { memo, useMemo, useState } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { resolveCategoryVisual, type CategoryVisual, type CategoryVisualInput } from '@/domain/categoryEngine';
import { faviconUrl, resolveMerchant } from '@/domain/merchants';
import { useTheme } from '@/theme';

/** Domains whose favicon failed to load this session — don't retry them in every row. */
const failedDomains = new Set<string>();

export interface CategoryBadgeProps {
  visual: CategoryVisual;
  size?: number;
  /** Adds a ring in the surface color (used for the corner badge over a logo). */
  ring?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** Tinted rounded-square badge with the category symbol. */
export function CategoryBadge({ visual, size = 44, ring = false, style }: CategoryBadgeProps) {
  const { colors } = useTheme();
  const hue = colors.category[visual.hue];
  const { Icon } = visual;
  const badge = (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.32,
        backgroundColor: hue.background,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icon size={Math.round(size * 0.5)} color={hue.foreground} strokeWidth={2.2} />
    </View>
  );
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        // The ring separates the corner badge from the logo behind it.
        ring ? { padding: 2, borderRadius: size * 0.32 + 2, backgroundColor: colors.surface } : null,
        style,
      ]}
    >
      {badge}
    </View>
  );
}

export interface CategoryIconEngineProps extends CategoryVisualInput {
  /** Stored logo domain (transactions.merchant_domain); resolved from the merchant name if absent. */
  merchantDomain?: string | null;
  size?: number;
  /** Set false to always show the category symbol (e.g. category pickers). */
  showLogo?: boolean;
}

/**
 * Automatic transaction icon:
 *  - known merchant → its logo (Google favicon) with a mini category badge in the corner;
 *  - otherwise → the category symbol in its colored badge (Fuel amber, Medication teal, …).
 * Falls back to the badge if the logo can't be loaded.
 */
export const CategoryIconEngine = memo(function CategoryIconEngine({
  merchantDomain,
  size = 44,
  showLogo = true,
  ...input
}: CategoryIconEngineProps) {
  const { colors } = useTheme();
  const visual = useMemo(
    () => resolveCategoryVisual(input),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [input.type, input.categorySlug, input.categoryName, input.categoryIcon, input.categoryColor, input.merchant, input.notes],
  );
  const domain = useMemo(
    () => (showLogo ? (merchantDomain ?? resolveMerchant(input.merchant)?.domain ?? null) : null),
    [showLogo, merchantDomain, input.merchant],
  );
  const [failedFor, setFailedFor] = useState<string | null>(null);
  // Rows are recycled in lists, so failure is tracked per domain, not per mount.
  const failed = !domain || failedFor === domain || failedDomains.has(domain);

  if (!domain || failed) {
    return (
      <View accessibilityLabel={`${visual.label}${input.merchant ? `, ${input.merchant}` : ''}`}>
        <CategoryBadge visual={visual} size={size} />
      </View>
    );
  }

  const mini = Math.round(size * 0.46);
  return (
    <View accessibilityLabel={`${input.merchant ?? domain}, ${visual.label}`} style={{ width: size, height: size }}>
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size * 0.32,
          backgroundColor: '#FFFFFF',
          borderWidth: 1,
          borderColor: colors.border,
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
        }}
      >
        <Image
          source={{ uri: faviconUrl(domain) }}
          style={{ width: size * 0.62, height: size * 0.62 }}
          contentFit="contain"
          cachePolicy="disk"
          transition={120}
          recyclingKey={domain}
          onError={() => {
            failedDomains.add(domain);
            setFailedFor(domain);
          }}
        />
      </View>
      <CategoryBadge visual={visual} size={mini} ring style={{ position: 'absolute', right: -mini * 0.3, bottom: -mini * 0.3 }} />
    </View>
  );
});
