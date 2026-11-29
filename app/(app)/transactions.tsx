import { Search, X } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, SectionList, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TransactionRow } from '@/components/transactions/TransactionRow';
import { amountForScope } from '@/domain/currency';
import { Chip, InlineMessage, Money, Text, TextField } from '@/components/ui';
import { useLedgerScope } from '@/hooks/useLedgerScope';
import { useTransactionActions } from '@/hooks/useTransactionActions';
import { toAppError } from '@/services/errors';
import { listTransactions } from '@/services/transactions';
import { useLedgerStore } from '@/stores/ledgerStore';
import { layout, radii, spacing, useTheme } from '@/theme';
import type { TransactionType } from '@/types/database';
import type { Transaction } from '@/types/domain';
import { formatRelativeDay } from '@/utils/date';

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

/** Full ledger for the current scope: search, type filter, day groups, infinite scroll. */
export default function AllActivityScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { scope, key, currency, isFamily } = useLedgerScope();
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

  const loadFirst = useCallback(async () => {
    if (!scope) return;
    const seq = ++requestSeq.current;
    setLoading(true);
    setError(null);
    try {
      const page = await listTransactions(scope, {
        limit: PAGE,
        type: filter === 'all' ? undefined : filter,
        search: debounced,
      });
      if (seq !== requestSeq.current) return;
      setRows(page);
      setDone(page.length < PAGE);
    } catch (e) {
      if (seq === requestSeq.current) setError(toAppError(e).message);
    } finally {
      if (seq === requestSeq.current) setLoading(false);
    }
    // `scope` is identified by `key`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, filter, debounced]);

  useEffect(() => {
    void loadFirst();
  }, [loadFirst, version]);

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
        after: last,
      });
      if (seq !== requestSeq.current) return;
      setRows((r) => [...r, ...page]);
      setDone(page.length < PAGE);
    } catch (e) {
      setError(toAppError(e).message);
    } finally {
      setLoadingMore(false);
    }
  };

  const actions = useTransactionActions();
  const sections = useMemo(() => groupByDay(rows, isFamily ? 'household' : 'personal'), [rows, isFamily]);

  return (
    <SectionList
      sections={sections}
      keyExtractor={(tx) => tx.id}
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={{ paddingHorizontal: layout.screenPaddingX, paddingBottom: insets.bottom + spacing.huge }}
      stickySectionHeadersEnabled={false}
      keyboardShouldPersistTaps="handled"
      onEndReachedThreshold={0.4}
      onEndReached={() => void loadMore()}
      refreshControl={<RefreshControl refreshing={loading && rows.length > 0} onRefresh={() => void loadFirst()} tintColor={colors.accent} />}
      ListHeaderComponent={
        <View style={{ gap: spacing.md, paddingTop: spacing.md, paddingBottom: spacing.sm }}>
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
      ListEmptyComponent={
        loading ? (
          <ActivityIndicator color={colors.accent} style={{ marginTop: spacing.huge }} />
        ) : (
          <Text variant="callout" color="textSecondary" align="center" style={{ marginTop: spacing.huge }}>
            {debounced ? `Nothing matches “${debounced}”.` : 'No entries yet.'}
          </Text>
        )
      }
      ListFooterComponent={loadingMore ? <ActivityIndicator color={colors.accent} style={{ marginVertical: spacing.xl }} /> : undefined}
    />
  );
}
