import { Stack, useLocalSearchParams } from 'expo-router';
import { Search, X } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Pressable, RefreshControl, SectionList, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TransactionRow } from '@/components/transactions/TransactionRow';
import { amountForScope } from '@/domain/currency';
import { monthFromParam } from '@/domain/monthHistory';
import { Card, Chip, InlineMessage, Money, Text, TextField } from '@/components/ui';
import { useFastScroll } from '@/components/ui/FastScroller';
import { useLedgerScope } from '@/hooks/useLedgerScope';
import { useTransactionActions } from '@/hooks/useTransactionActions';
import { fetchPeriodSummary } from '@/services/analytics';
import { toAppError } from '@/services/errors';
import { listTransactions } from '@/services/transactions';
import { useLedgerStore } from '@/stores/ledgerStore';
import { layout, radii, spacing, useTheme } from '@/theme';
import type { TransactionType } from '@/types/database';
import type { PeriodSummary, Transaction } from '@/types/domain';
import { formatMonthYear, formatRelativeDay } from '@/utils/date';

const PAGE = 40;
type Filter = 'all' | TransactionType;

interface Section {
  title: string;
  net: number;
  data: Transaction[];
}

function groupByDay(rows: Transaction[], scope: 'personal' | 'household'): Section[] {
  const sections: Section[] = [];
  for (const tx of rows) {
    const title = formatRelativeDay(tx.transaction_date);
    let section = sections[sections.length - 1];
    if (!section || section.title !== title) {
      section = { title, net: 0, data: [] };
      sections.push(section);
    }
    section.data.push(tx);
    const value = amountForScope(tx, scope);
    section.net += tx.type === 'credit' ? value : -value;
  }
  return sections;
}

/**
 * Full ledger for the current scope: search, type filter, day groups, infinite scroll.
 * With `month` ("2026-12", from Reports → Monthly history) only that month, with its totals.
 */
export default function AllActivityScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { scope, key, currency, isFamily, householdId } = useLedgerScope();
  const { month } = useLocalSearchParams<{ month?: string }>();
  const range = useMemo(() => monthFromParam(month), [month]);
  const version = useLedgerStore((s) => s.version);

  const [rows, setRows] = useState<Transaction[]>([]);
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestSeq = useRef(0);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(query), 300);
    return () => clearTimeout(t);
  }, [query]);

  const rowsRef = useRef<Transaction[]>([]);
  rowsRef.current = rows;

  /**
   * Load from the newest entry. `keep` is a background reload after an entry
   * changed (edit, delete, a new voice entry, a family member's entry): it
   * re-reads as many rows as are already shown, with no spinner, so the list
   * stays where you scrolled instead of jumping back to the first page.
   */
  const loadFirst = useCallback(
    async ({ keep = false }: { keep?: boolean } = {}) => {
      if (!scope) return;
      const seq = ++requestSeq.current;
      const limit = keep ? Math.max(PAGE, rowsRef.current.length) : PAGE;
      if (!keep) setLoading(true);
      setError(null);
      try {
        const page = await listTransactions(scope, {
          limit,
          type: filter === 'all' ? undefined : filter,
          search: debounced,
          range: range ?? undefined,
        });
        if (seq !== requestSeq.current) return;
        setRows(page);
        setDone(page.length < limit);
      } catch (e) {
        if (seq === requestSeq.current) setError(toAppError(e).message);
      } finally {
        if (seq === requestSeq.current) setLoading(false);
      }
    },
    // `scope` is identified by `key`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key, filter, debounced, range],
  );

  // New scope, filter or search: start from the top.
  useEffect(() => {
    void loadFirst();
  }, [loadFirst]);

  // An entry changed somewhere: refresh in place.
  const seenVersion = useRef(version);
  useEffect(() => {
    if (seenVersion.current === version) return;
    seenVersion.current = version;
    void loadFirst({ keep: true });
    // Only on version changes; loadFirst's own changes are handled above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version]);

  const [totals, setTotals] = useState<PeriodSummary | null>(null);
  const [pulls, setPulls] = useState(0);
  useEffect(() => {
    if (!scope || !range) return setTotals(null);
    let cancelled = false;
    fetchPeriodSummary(range, householdId)
      .then((summary) => {
        if (!cancelled) setTotals(summary);
      })
      // The entries still show; loading them reports any connection problem.
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
    // `scope`/`householdId` are identified by `key`; `version` and `pulls` are only triggers.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, range, version, pulls]);

  const [refreshing, setRefreshing] = useState(false);
  const pullToRefresh = async () => {
    setRefreshing(true);
    setPulls((n) => n + 1);
    await loadFirst({ keep: true });
    setRefreshing(false);
  };

  const loadMore = async () => {
    const last = rows[rows.length - 1];
    if (!scope || done || loadingMore || loading || !last) return;
    setLoadingMore(true);
    const seq = requestSeq.current;
    try {
      const page = await listTransactions(scope, {
        limit: PAGE,
        type: filter === 'all' ? undefined : filter,
        search: debounced,
        range: range ?? undefined,
        after: last,
      });
      if (seq !== requestSeq.current) return;
      setRows((r) => [...r, ...page]);
      setDone(page.length < PAGE);
    } catch (e) {
      if (seq === requestSeq.current) setError(toAppError(e).message);
    } finally {
      setLoadingMore(false);
    }
  };

  const actions = useTransactionActions();
  const sections = useMemo(() => groupByDay(rows, isFamily ? 'household' : 'personal'), [rows, isFamily]);
  const listRef = useRef<SectionList<Transaction, Section>>(null);
  const fast = useFastScroll((y) => listRef.current?.getScrollResponder()?.scrollTo({ y, animated: false }), {
    top: spacing.sm,
    bottom: insets.bottom + spacing.sm,
  });

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }} {...fast.containerProps}>
      {range ? <Stack.Screen options={{ title: formatMonthYear(range.start) }} /> : null}
      <Animated.SectionList
        ref={listRef}
        {...fast.scrollProps}
        sections={sections}
        keyExtractor={(tx) => tx.id}
        style={{ backgroundColor: colors.background }}
        contentContainerStyle={{ paddingHorizontal: layout.screenPaddingX, paddingBottom: insets.bottom + spacing.huge }}
        stickySectionHeadersEnabled={false}
        keyboardShouldPersistTaps="handled"
        onEndReachedThreshold={0.4}
        onEndReached={() => void loadMore()}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void pullToRefresh()} tintColor={colors.accent} />}
        ListHeaderComponent={
          <View style={{ gap: spacing.md, paddingTop: spacing.md, paddingBottom: spacing.sm }}>
            {totals ? (
              <Card padding="md">
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: spacing.md }}>
                  <View style={{ gap: 2 }}>
                    <Text variant="caption" color="textSecondary">
                      Income
                    </Text>
                    <Money amount={totals.totalCredit} currency={currency} type="credit" />
                  </View>
                  <View style={{ gap: 2 }}>
                    <Text variant="caption" color="textSecondary">
                      Spent
                    </Text>
                    <Money amount={totals.totalDebit} currency={currency} type="debit" />
                  </View>
                  <View style={{ gap: 2 }}>
                    <Text variant="caption" color="textSecondary">
                      Saved
                    </Text>
                    <Money amount={totals.netSavings} currency={currency} />
                  </View>
                </View>
              </Card>
            ) : null}
            <TextField
              label="Search"
              value={query}
              onChangeText={setQuery}
              placeholder="Merchant, source or note"
              autoCorrect={false}
              returnKeyType="search"
              leading={<Search size={18} color={colors.textTertiary} />}
              trailing={
                query ? (
                  <Pressable onPress={() => setQuery('')} accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={layout.hitSlop}>
                    <X size={18} color={colors.textTertiary} />
                  </Pressable>
                ) : null
              }
            />
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <Chip label="All" selected={filter === 'all'} onPress={() => setFilter('all')} />
              <Chip label="Expenses" selected={filter === 'debit'} onPress={() => setFilter('debit')} tint={colors.debit} />
              <Chip label="Income" selected={filter === 'credit'} onPress={() => setFilter('credit')} tint={colors.credit} />
            </View>
            {error ? <InlineMessage tone="error" message={error} /> : null}
          </View>
        }
        renderSectionHeader={({ section }) => (
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingTop: spacing.lg, paddingBottom: spacing.sm, paddingHorizontal: spacing.xs }}>
            <Text variant="overline" color="textSecondary">
              {section.title}
            </Text>
            <Money amount={section.net} currency={currency} size="caption" color="textSecondary" />
          </View>
        )}
        renderItem={({ item, index, section }) => (
          <View
            style={{
              overflow: 'hidden',
              borderTopLeftRadius: index === 0 ? radii.lg : 0,
              borderTopRightRadius: index === 0 ? radii.lg : 0,
              borderBottomLeftRadius: index === section.data.length - 1 ? radii.lg : 0,
              borderBottomRightRadius: index === section.data.length - 1 ? radii.lg : 0,
            }}
          >
            <TransactionRow
              tx={item}
              onPress={actions.open}
              onEdit={actions.canModify(item) ? actions.edit : undefined}
              onDelete={actions.canModify(item) ? actions.remove : undefined}
              showAuthor={isFamily}
              scopeCurrency={isFamily ? currency : null}
              showDate={false}
              isLast={index === section.data.length - 1}
            />
          </View>
        )}
        // After an error nothing was loaded, which is not the same as having no entries.
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator color={colors.accent} style={{ marginTop: spacing.huge }} />
          ) : error ? undefined : (
            <Text variant="callout" color="textSecondary" align="center" style={{ marginTop: spacing.huge }}>
              {debounced ? `Nothing matches “${debounced}”.` : range ? 'No entries in this month.' : 'No entries yet.'}
            </Text>
          )
        }
        ListFooterComponent={loadingMore ? <ActivityIndicator color={colors.accent} style={{ marginVertical: spacing.xl }} /> : undefined}
      />
      {fast.scroller}
    </View>
  );
}
