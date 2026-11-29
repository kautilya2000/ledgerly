import * as Haptics from 'expo-haptics';
import { Mic, Pencil, Trash2, Users } from 'lucide-react-native';
import { memo, useRef } from 'react';
import { Pressable, View } from 'react-native';
import ReanimatedSwipeable, { type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';
import Animated, { Extrapolation, interpolate, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import { CategoryIconEngine } from '@/components/category/CategoryIconEngine';
import { Money, Text } from '@/components/ui';
import { spacing, useTheme } from '@/theme';
import type { Transaction } from '@/types/domain';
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
}: TransactionRowProps) {
  const { colors } = useTheme();
  const swipeRef = useRef<SwipeableMethods>(null);
  const title = (tx.type === 'debit' ? tx.merchant : tx.source) || tx.category.name;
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
        merchant={tx.type === 'debit' ? tx.merchant : tx.source}
        merchantDomain={tx.merchant_domain}
        notes={tx.notes}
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
      <Money amount={tx.amount} currency={tx.currency} type={tx.type} />
    </Pressable>
  );

  if (!swipeable) return row;

  return (
    <ReanimatedSwipeable
      ref={swipeRef}
      friction={2}
      rightThreshold={ACTION_WIDTH / 2}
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
