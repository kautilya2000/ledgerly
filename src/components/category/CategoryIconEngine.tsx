import { Image } from 'expo-image';
import { memo, useMemo, useState } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { resolveCategoryVisual, type CategoryVisual, type CategoryVisualInput } from '@/domain/categoryEngine';
import { faviconFallbackUrl, faviconUrl, resolveMerchant } from '@/domain/merchants';
import { useBrandDomain } from '@/services/brandLogos';
import { useTheme } from '@/theme';

/** Domains whose logo failed to load this session (1: Google's icon, 2: both sources) — not retried in every row. */
const failedDomains = new Map<string, 1 | 2>();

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
  const knownDomain = useMemo(
    () => (showLogo ? (merchantDomain ?? resolveMerchant(input.merchant)?.domain ?? null) : null),
    [showLogo, merchantDomain, input.merchant],
  );
  // Any other brand named in a debit is looked up online once ("Ameren", "First Watch").
  const lookedUp = useBrandDomain(showLogo && !knownDomain && input.type === 'debit' ? input.merchant : null);
  const domain = knownDomain ?? lookedUp;
  // Rows are recycled in lists, so failures are tracked per domain, not per mount.
  const [failure, setFailure] = useState<{ domain: string; stage: 1 | 2 } | null>(null);
  const stage = domain ? Math.max(failedDomains.get(domain) ?? 0, failure?.domain === domain ? failure.stage : 0) : 0;
  const failed = !domain || stage === 2;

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
          source={{ uri: stage === 1 ? faviconFallbackUrl(domain) : faviconUrl(domain) }}
          style={{ width: size * 0.62, height: size * 0.62 }}
          contentFit="contain"
          cachePolicy="disk"
          transition={120}
          recyclingKey={`${domain}:${stage}`}
          onError={() => {
            // Google first, then DuckDuckGo's icon, then the category badge.
            const next = stage === 0 ? 1 : 2;
            failedDomains.set(domain, next);
            setFailure({ domain, stage: next });
          }}
        />
      </View>
      <CategoryBadge visual={visual} size={mini} ring style={{ position: 'absolute', right: -mini * 0.3, bottom: -mini * 0.3 }} />
    </View>
  );
});
