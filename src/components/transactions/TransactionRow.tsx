import * as Haptics from 'expo-haptics';
import { Mic, Pencil, Trash2, Users } from 'lucide-react-native';
import { memo, useRef } from 'react';
import { Pressable, View } from 'react-native';
import ReanimatedSwipeable, { type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';
import Animated, { Extrapolation, interpolate, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import { CategoryIconEngine } from '@/components/category/CategoryIconEngine';
import { needsConversionHint } from '@/domain/currency';
import { describeEntry } from '@/domain/entryDescription';
import { Money, Text } from '@/components/ui';
import { spacing, useTheme } from '@/theme';
import type { Transaction } from '@/types/domain';
import { formatMoney } from '@/utils/currency';
import { formatRelativeDay } from '@/utils/date';

const ACTION_WIDTH = 76;

function RightActions({
  progress,
  onEdit,
  onDelete,
}: {
  progress: SharedValue<number>;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { colors } = useTheme();
  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: interpolate(progress.value, [0, 1], [ACTION_WIDTH * 2, 0], Extrapolation.CLAMP) }],
  }));
  return (
    <Animated.View style={[{ flexDirection: 'row', width: ACTION_WIDTH * 2 }, style]}>
      <Pressable
        onPress={onEdit}
        accessibilityRole="button"
        accessibilityLabel="Edit"
        style={{ width: ACTION_WIDTH, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', gap: 4 }}
      >
        <Pencil size={18} color={colors.textOnAccent} />
        <Text variant="caption" color="textOnAccent">
          Edit
        </Text>
      </Pressable>
      <Pressable
        onPress={onDelete}
        accessibilityRole="button"
        accessibilityLabel="Delete"
        style={{ width: ACTION_WIDTH, backgroundColor: colors.danger, alignItems: 'center', justifyContent: 'center', gap: 4 }}
      >
        <Trash2 size={18} color={colors.textOnAccent} />
        <Text variant="caption" color="textOnAccent">
          Delete
        </Text>
      </Pressable>
    </Animated.View>
  );
}

export interface TransactionRowProps {
  tx: Transaction;
  onPress: (tx: Transaction) => void;
  /** Present only for rows the user may change (their own). */
  onEdit?: (tx: Transaction) => void;
  onDelete?: (tx: Transaction) => void;
  showAuthor?: boolean;
  showDate?: boolean;
  isLast?: boolean;
  /** Family view: the household currency. Rows in another currency show their converted value. */
  scopeCurrency?: string | null;
}

/** Ledger row with logo/category icon; swipe left to edit or delete. */
export const TransactionRow = memo(function TransactionRow({
  tx,
  onPress,
  onEdit,
  onDelete,
  showAuthor = false,
  showDate = true,
  isLast = false,
  scopeCurrency = null,
}: TransactionRowProps) {
  const { colors } = useTheme();
  const swipeRef = useRef<SwipeableMethods>(null);
  const described = describeEntry(tx);
  const title = described.counterparty || tx.category.name;
  const meta = [tx.category.name, showDate ? formatRelativeDay(tx.transaction_date) : null].filter(Boolean).join(' · ');
  const swipeable = Boolean(onEdit && onDelete);

  const row = (
    <Pressable
      onPress={() => onPress(tx)}
      accessibilityRole="button"
      accessibilityHint={swipeable ? 'Swipe left to edit or delete' : undefined}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.md,
        backgroundColor: pressed ? colors.surfacePressed : colors.surface,
        borderBottomWidth: isLast ? 0 : 1,
        borderBottomColor: colors.divider,
      })}
    >
      <CategoryIconEngine
        type={tx.type}
        categorySlug={tx.category.slug}
        categoryName={tx.category.name}
        categoryIcon={tx.category.icon}
        categoryColor={tx.category.color}
        merchant={described.counterparty}
        merchantDomain={tx.merchant_domain}
        notes={described.notes}
        size={42}
      />
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="callout" numberOfLines={1} style={{ fontWeight: '600' }}>
          {title}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
          {tx.created_via === 'voice' ? <Mic size={12} color={colors.accent} accessibilityLabel="Logged by voice" /> : null}
          {tx.household_id && !showAuthor ? <Users size={12} color={colors.textTertiary} accessibilityLabel="Shared with family" /> : null}
          <Text variant="caption" color="textSecondary" numberOfLines={1} style={{ flexShrink: 1 }}>
            {showAuthor && tx.author?.full_name ? `${tx.author.full_name.split(' ')[0]} · ` : ''}
            {meta}
          </Text>
        </View>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 2 }}>
        <Money amount={tx.amount} currency={tx.currency} type={tx.type} />
        {scopeCurrency && needsConversionHint(tx, scopeCurrency) ? (
          <Text variant="captionMoney" color="textTertiary" accessibilityLabel={`About ${formatMoney(tx.household_amount ?? 0, { currency: scopeCurrency })} in household currency`}>
            ≈ {formatMoney(tx.household_amount ?? 0, { currency: scopeCurrency })}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );

  if (!swipeable) return row;

  return (
    <ReanimatedSwipeable
      ref={swipeRef}
      friction={2}
      rightThreshold={ACTION_WIDTH / 2}
      // Needs a clear sideways drag before the row moves, so scrolling the list isn't caught as a swipe.
      dragOffsetFromRight={-24}
      dragOffsetFromLeft={24}
      overshootRight={false}
      onSwipeableWillOpen={() => Haptics.selectionAsync().catch(() => undefined)}
      renderRightActions={(progress) => (
        <RightActions
          progress={progress}
          onEdit={() => {
            swipeRef.current?.close();
            onEdit?.(tx);
          }}
          onDelete={() => {
            swipeRef.current?.close();
            onDelete?.(tx);
          }}
        />
      )}
    >
      {row}
    </ReanimatedSwipeable>
  );
});
