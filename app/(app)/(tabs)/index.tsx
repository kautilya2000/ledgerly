import { router } from 'expo-router';
import { ArrowDownLeft, ArrowUpRight, ChevronRight, ReceiptText, UsersRound } from 'lucide-react-native';
import { Pressable, RefreshControl, View } from 'react-native';
import Animated, { FadeInDown, LinearTransition } from 'react-native-reanimated';

import { BalanceCard } from '@/components/dashboard/BalanceCard';
import { StatementReadyBanner } from '@/components/reports/StatementReadyBanner';
import { ViewModeToggle } from '@/components/household/ViewModeToggle';
import { TransactionRow } from '@/components/transactions/TransactionRow';
import { Avatar, Button, Card, InlineMessage, Screen, Text } from '@/components/ui';
import { useLedgerScope } from '@/hooks/useLedgerScope';
import { useTabBarInset } from '@/hooks/useTabBarInset';
import { useTourTarget } from '@/hooks/useTourTarget';
import { useTransactionActions } from '@/hooks/useTransactionActions';
import { useActiveHousehold } from '@/stores/householdStore';
import { useLedgerStore } from '@/stores/ledgerStore';
import { displayNameOf, useSessionStore } from '@/stores/sessionStore';
import { layout, radii, spacing, useTheme } from '@/theme';

function greeting(now = new Date()): string {
  const h = now.getHours();
  if (h < 5) return 'Good evening';
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

function QuickAction({ label, tone, onPress }: { label: string; tone: 'credit' | 'debit'; onPress: () => void }) {
  const { colors } = useTheme();
  const Icon = tone === 'credit' ? ArrowDownLeft : ArrowUpRight;
  const color = tone === 'credit' ? colors.credit : colors.debit;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        padding: spacing.md,
        borderRadius: radii.md,
        backgroundColor: pressed ? colors.surfacePressed : colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
      })}
    >
      <View
        style={{
          width: 32,
          height: 32,
          borderRadius: radii.sm,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: tone === 'credit' ? colors.creditSurface : colors.debitSurface,
        }}
      >
        <Icon size={18} color={color} />
      </View>
      <Text variant="subhead">{label}</Text>
    </Pressable>
  );
}

export default function HomeScreen() {
  const { colors } = useTheme();
  const bottomInset = useTabBarInset();
  const profile = useSessionStore((s) => s.profile);
  const user = useSessionStore((s) => s.user);
  const household = useActiveHousehold();
  const { currency, isFamily } = useLedgerScope();
  const recent = useLedgerStore((s) => s.recent);
  const summary = useLedgerStore((s) => s.summary);
  const month = useLedgerStore((s) => s.month);
  const loading = useLedgerStore((s) => s.loading);
  const error = useLedgerStore((s) => s.error);
  const refresh = useLedgerStore((s) => s.refresh);
  const actions = useTransactionActions();
  const name = displayNameOf(profile, user);
  const balanceTarget = useTourTarget('balance');
  const toggleTarget = useTourTarget('view-toggle');
  const actionsTarget = useTourTarget('quick-actions');

  const addEntry = (type: 'debit' | 'credit') => router.push({ pathname: '/transaction/editor', params: { type } });

  return (
    <Screen
      bottomInset={bottomInset}
      refreshControl={<RefreshControl refreshing={loading && recent.length > 0} onRefresh={() => void refresh()} tintColor={colors.accent} />}
    >
      <View style={{ gap: spacing.xl }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <Pressable onPress={() => router.push('/profile')} accessibilityRole="button" accessibilityLabel="Open profile">
            <Avatar name={name} uri={profile?.avatar_url} size={44} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text variant="caption" color="textSecondary">
              {greeting()}
            </Text>
            <Text variant="h2" numberOfLines={1}>
              {name.split(' ')[0]}
            </Text>
          </View>
        </View>

        {household ? (
          <View ref={toggleTarget.ref} onLayout={toggleTarget.onLayout} collapsable={false}>
            <ViewModeToggle />
          </View>
        ) : null}

        <StatementReadyBanner />

        <View ref={balanceTarget.ref} onLayout={balanceTarget.onLayout} collapsable={false}>
          <BalanceCard summary={summary} month={month} currency={currency} scopeLabel={isFamily && household ? household.name : 'Personal'} />
        </View>

        <View ref={actionsTarget.ref} onLayout={actionsTarget.onLayout} collapsable={false} style={{ flexDirection: 'row', gap: spacing.md }}>
          <QuickAction label="Add income" tone="credit" onPress={() => addEntry('credit')} />
          <QuickAction label="Add expense" tone="debit" onPress={() => addEntry('debit')} />
        </View>

        {error ? <InlineMessage tone="error" message={error} /> : null}

        {!household ? (
          <Pressable onPress={() => router.push('/household/create')} accessibilityRole="button" accessibilityLabel="Set up family sharing">
            <Card>
              <View style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}>
                <View style={{ width: 40, height: 40, borderRadius: radii.md, backgroundColor: colors.accentMuted, alignItems: 'center', justifyContent: 'center' }}>
                  <UsersRound size={20} color={colors.accent} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text variant="subhead">Budget together</Text>
                  <Text variant="caption" color="textSecondary">
                    Create a household to share spending with family.
                  </Text>
                </View>
                <ChevronRight size={18} color={colors.textTertiary} />
              </View>
            </Card>
          </Pressable>
        ) : null}

        <View style={{ gap: spacing.md }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text variant="h3">Recent activity</Text>
            {recent.length > 0 ? (
              <Pressable onPress={() => router.push('/transactions')} hitSlop={layout.hitSlop} accessibilityRole="link">
                <Text variant="subhead" color="accent">
                  See all
                </Text>
              </Pressable>
            ) : null}
          </View>

          {recent.length > 0 ? (
            <Card padding="none">
              {recent.map((tx, i) => (
                <Animated.View key={tx.id} entering={FadeInDown.delay(Math.min(i, 8) * 30).duration(240)} layout={LinearTransition}>
                  <TransactionRow
                    tx={tx}
                    onPress={actions.open}
                    onEdit={actions.canModify(tx) ? actions.edit : undefined}
                    onDelete={actions.canModify(tx) ? actions.remove : undefined}
                    showAuthor={isFamily}
                    scopeCurrency={isFamily ? currency : null}
                    isLast={i === recent.length - 1}
                  />
                </Animated.View>
              ))}
            </Card>
          ) : loading ? (
            <Card padding="none">
              {[0, 1, 2].map((i) => (
                <View key={i} style={{ flexDirection: 'row', gap: spacing.md, padding: spacing.lg, alignItems: 'center' }}>
                  <View style={{ width: 42, height: 42, borderRadius: 13, backgroundColor: colors.skeleton }} />
                  <View style={{ flex: 1, gap: spacing.xs }}>
                    <View style={{ height: 12, width: '55%', borderRadius: 6, backgroundColor: colors.skeleton }} />
                    <View style={{ height: 10, width: '35%', borderRadius: 5, backgroundColor: colors.skeleton }} />
                  </View>
                </View>
              ))}
            </Card>
          ) : (
            <Card>
              <View style={{ alignItems: 'center', gap: spacing.md, paddingVertical: spacing.lg }}>
                <ReceiptText size={32} color={colors.textTertiary} />
                <Text variant="bodyStrong">{isFamily ? 'No shared entries yet' : 'No entries yet'}</Text>
                <Text variant="caption" color="textSecondary" align="center">
                  {isFamily
                    ? 'Entries family members share appear here.'
                    : 'Log your salary and your first expense to see your balance and savings rate.'}
                </Text>
                <Button label="Add your first entry" size="md" onPress={() => addEntry('debit')} />
              </View>
            </Card>
          )}
        </View>
      </View>
    </Screen>
  );
}
