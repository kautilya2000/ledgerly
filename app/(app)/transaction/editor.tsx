import * as Haptics from 'expo-haptics';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Building2, Mic, NotebookPen, Store, Trash2 } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CategoryIconEngine } from '@/components/category/CategoryIconEngine';
import { AmountInput } from '@/components/transactions/AmountInput';
import { CategoryPicker } from '@/components/transactions/CategoryPicker';
import { DateField } from '@/components/transactions/DateField';
import { Button, Chip, InlineMessage, ListRow, SegmentedControl, Text, TextField } from '@/components/ui';
import { DEFAULT_CATEGORY_SLUG } from '@/constants/categories';
import { PAYMENT_METHODS } from '@/constants/config';
import { DEFAULT_CURRENCY } from '@/constants/currencies';
import { categorySlugFromLabel, inferCategorySlug } from '@/domain/categoryEngine';
import { resolveMerchant, suggestMerchants } from '@/domain/merchants';
import { useFxPreview } from '@/hooks/useFxPreview';
import { useLedgerScope } from '@/hooks/useLedgerScope';
import { toAppError } from '@/services/errors';
import { getTransaction, recentCounterparties } from '@/services/transactions';
import { useCategoryStore } from '@/stores/categoryStore';
import { useActiveHousehold } from '@/stores/householdStore';
import { useLedgerStore } from '@/stores/ledgerStore';
import { useSessionStore } from '@/stores/sessionStore';
import { toast } from '@/stores/toastStore';
import { layout, spacing, useTheme } from '@/theme';
import type { PaymentMethod, TransactionType } from '@/types/database';
import type { Transaction } from '@/types/domain';
import { formatMoney, parseAmount } from '@/utils/currency';
import { today } from '@/utils/date';

type Params = {
  id?: string;
  type?: string;
  /** Prefill (used by Jarvis voice confirmation in Phase 4). */
  amount?: string;
  merchant?: string;
  category?: string;
  date?: string;
  notes?: string;
  via?: string;
  transcript?: string;
  confidence?: string;
};

const CREDIT_SOURCES = ['Monthly Salary', 'Bonus', 'Freelance Project', 'Refund', 'Dividends', 'Interest'];

/**
 * Add / edit sheet for debits (expenses) and credits (salary & income).
 * The category is picked automatically from the merchant or source until the
 * user chooses one; known merchants get their logo.
 */
export default function TransactionEditorScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<Params>();
  const editingId = params.id ?? null;

  const userId = useSessionStore((s) => s.user?.id);
  const profileCurrency = useSessionStore((s) => s.profile?.currency ?? DEFAULT_CURRENCY);
  const household = useActiveHousehold();
  const { isFamily } = useLedgerScope();
  const categories = useCategoryStore((s) => s.categories);
  const loadCategories = useCategoryStore((s) => s.load);
  const saveTransaction = useLedgerStore((s) => s.save);
  const removeTransaction = useLedgerStore((s) => s.remove);
  const restoreTransaction = useLedgerStore((s) => s.restore);

  const initialType: TransactionType = params.type === 'credit' ? 'credit' : 'debit';
  const [type, setType] = useState<TransactionType>(initialType);
  const [amountText, setAmountText] = useState(params.amount ? String(parseAmount(params.amount) ?? '') : '');
  const [counterparty, setCounterparty] = useState(params.merchant ?? '');
  const [categorySlug, setCategorySlug] = useState<string>(
    params.category ? categorySlugFromLabel(initialType, params.category) : DEFAULT_CATEGORY_SLUG[initialType],
  );
  const [categoryTouched, setCategoryTouched] = useState(Boolean(params.category));
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | null>('debit_card');
  const [date, setDate] = useState(params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date) ? params.date : today());
  const [notes, setNotes] = useState(params.notes ?? '');
  const [share, setShare] = useState(Boolean(household) && isFamily);
  const [recent, setRecent] = useState<string[]>([]);
  const [existing, setExisting] = useState<Transaction | null>(null);
  const [loadingExisting, setLoadingExisting] = useState(Boolean(editingId));
  const [amountError, setAmountError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const readOnly = Boolean(existing && existing.user_id !== userId);
  // Entries are recorded in the author's own (country) currency; shared ones are
  // also converted to the household currency when saved.
  const currency = existing?.currency ?? profileCurrency;
  const conversion = useFxPreview({
    from: currency,
    to: share && household ? household.currency : null,
    date,
    amount: parseAmount(amountText),
  });
  const via = existing?.created_via ?? (params.via === 'voice' ? 'voice' : 'manual');
  // What Jarvis heard: the new entry's words, or the saved ones when opening an older voice entry.
  const heard = params.transcript ?? existing?.voice_transcript ?? null;

  useEffect(() => {
    void loadCategories().catch(() => undefined);
  }, [loadCategories]);

  // Load the row when editing.
  useEffect(() => {
    if (!editingId) return;
    let cancelled = false;
    const cached = useLedgerStore.getState().recent.find((t) => t.id === editingId);
    (cached ? Promise.resolve(cached) : getTransaction(editingId))
      .then((tx) => {
        if (cancelled || !tx) return;
        setExisting(tx);
        setType(tx.type);
        setAmountText(String(tx.amount));
        setCounterparty((tx.type === 'debit' ? tx.merchant : tx.source) ?? '');
        setCategorySlug(tx.category.slug);
        setCategoryTouched(true);
        setPaymentMethod(tx.payment_method);
        setDate(tx.transaction_date);
        setNotes(tx.notes ?? '');
        setShare(Boolean(tx.household_id));
      })
      .catch((e: unknown) => setError(toAppError(e).message))
      .finally(() => !cancelled && setLoadingExisting(false));
    return () => {
      cancelled = true;
    };
  }, [editingId]);

  // Recent merchants / sources for suggestions.
  useEffect(() => {
    if (!userId) return;
    recentCounterparties(userId, type).then(setRecent).catch(() => setRecent([]));
  }, [userId, type]);

  // Auto-pick the category from what was typed, until the user picks one.
  const suggestedSlug = useMemo(() => {
    if (!counterparty.trim() && !notes.trim()) return null;
    return inferCategorySlug(type, counterparty, notes) ?? resolveMerchant(counterparty)?.category ?? null;
  }, [type, counterparty, notes]);

  useEffect(() => {
    if (!categoryTouched) setCategorySlug(suggestedSlug ?? DEFAULT_CATEGORY_SLUG[type]);
  }, [suggestedSlug, categoryTouched, type]);

  const switchType = (next: TransactionType) => {
    if (next === type) return;
    setType(next);
    setCounterparty('');
    setCategoryTouched(false);
    setCategorySlug(DEFAULT_CATEGORY_SLUG[next]);
  };

  const suggestions = useMemo(() => {
    if (type === 'credit') {
      const q = counterparty.trim().toLowerCase();
      return [...recent, ...CREDIT_SOURCES].filter((s, i, all) => all.indexOf(s) === i && (!q || s.toLowerCase().includes(q))).slice(0, 6);
    }
    return suggestMerchants(counterparty, recent);
  }, [type, counterparty, recent]);
  const showSuggestions = suggestions.length > 0 && !suggestions.some((s) => s.toLowerCase() === counterparty.trim().toLowerCase());

  const save = async () => {
    const amount = parseAmount(amountText);
    if (!amount) {
      setAmountError('Enter an amount');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => undefined);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const resolved = type === 'debit' ? resolveMerchant(counterparty) : null;
      const saved = await saveTransaction(
        {
          type,
          amount,
          categorySlug,
          merchant: type === 'debit' ? (resolved?.name ?? null) : null,
          merchantDomain: resolved?.domain ?? null,
          source: type === 'credit' ? counterparty.trim() || null : null,
          paymentMethod: type === 'debit' ? paymentMethod : null,
          notes: notes.trim() || null,
          transactionDate: date,
          createdVia: via,
          shareWithHousehold: share && Boolean(household),
          voiceTranscript: params.transcript ?? null,
          parseConfidence: params.confidence ? Number(params.confidence) : null,
        },
        { household: household ? { id: household.id, currency: household.currency } : null, currency, editingId: editingId ?? undefined },
      );
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      const label = saved.type === 'debit' ? (saved.merchant ? ` at ${saved.merchant}` : '') : saved.source ? ` from ${saved.source}` : '';
      toast.success(
        `${editingId ? 'Updated' : 'Logged'} ${formatMoney(saved.amount, { currency: saved.currency })} ${saved.type === 'debit' ? 'expense' : 'income'}${label}`,
      );
      router.back();
    } catch (e) {
      setError(toAppError(e).message);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => undefined);
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = () => {
    if (!existing) return;
    Alert.alert('Delete this entry?', 'You can undo right after deleting.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          removeTransaction(existing.id)
            .then(() => {
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined);
              toast.show({ message: 'Entry deleted', action: { label: 'Undo', onPress: () => void restoreTransaction(existing) } });
              router.back();
            })
            .catch((e: unknown) => setError(toAppError(e).message));
        },
      },
    ]);
  };

  const title = editingId ? (readOnly ? 'Entry' : 'Edit entry') : type === 'debit' ? 'Add expense' : 'Add income';

  if (loadingExisting) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background }}>
        <Stack.Screen options={{ title }} />
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.background }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ title }} />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: layout.screenPaddingX, paddingBottom: insets.bottom + spacing.huge, gap: spacing.xl }}
      >
        {!editingId ? (
          <SegmentedControl<TransactionType>
            accessibilityLabel="Entry type"
            value={type}
            onChange={switchType}
            segments={[
              { value: 'debit', label: 'Expense' },
              { value: 'credit', label: 'Salary / Income' },
            ]}
          />
        ) : null}

        {readOnly && existing ? (
          <InlineMessage tone="info" message={`Logged by ${existing.author?.full_name ?? 'a family member'}. Only they can edit it.`} />
        ) : null}
        {via === 'voice' ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs, alignSelf: 'center' }}>
            <Mic size={14} color={colors.accent} />
            <Text variant="caption" color="accent">
              Logged with Jarvis{heard ? ` · “${heard}”` : ''}
            </Text>
          </View>
        ) : null}

        <View style={{ alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm }}>
          <CategoryIconEngine type={type} categorySlug={categorySlug} merchant={type === 'debit' ? counterparty : null} notes={notes} size={56} />
          <AmountInput
            value={amountText}
            onChange={(t) => {
              setAmountText(t);
              setAmountError(null);
            }}
            currency={currency}
            type={type}
            autoFocus={!editingId && !params.amount}
            error={amountError}
          />
        </View>

        {error ? <InlineMessage tone="error" message={error} /> : null}

        <View style={{ gap: spacing.sm }} pointerEvents={readOnly ? 'none' : 'auto'}>
          <TextField
            label={type === 'debit' ? 'Merchant' : 'Source'}
            value={counterparty}
            onChangeText={setCounterparty}
            placeholder={type === 'debit' ? "e.g. Sam's Club" : 'e.g. Acme Corp salary'}
            autoCapitalize="words"
            autoCorrect={false}
            maxLength={120}
            returnKeyType="done"
            leading={type === 'debit' ? <Store size={18} color={colors.textTertiary} /> : <Building2 size={18} color={colors.textTertiary} />}
          />
          {showSuggestions ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" contentContainerStyle={{ gap: spacing.sm }}>
              {suggestions.map((s) => (
                <Chip key={s} label={s} onPress={() => setCounterparty(s)} />
              ))}
            </ScrollView>
          ) : null}
        </View>

        <View style={{ gap: spacing.sm }} pointerEvents={readOnly ? 'none' : 'auto'}>
          <Text variant="subhead" color="textSecondary">
            Category
          </Text>
          {categories.length === 0 ? (
            <ActivityIndicator color={colors.accent} />
          ) : (
            <CategoryPicker
              categories={categories}
              type={type}
              value={categorySlug}
              suggested={categoryTouched ? null : suggestedSlug}
              onChange={(slug) => {
                setCategorySlug(slug);
                setCategoryTouched(true);
              }}
            />
          )}
        </View>

        {type === 'debit' ? (
          <View style={{ gap: spacing.sm }} pointerEvents={readOnly ? 'none' : 'auto'}>
            <Text variant="subhead" color="textSecondary">
              Paid with
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
              {PAYMENT_METHODS.map((m) => (
                <Chip key={m.value} label={m.label} selected={paymentMethod === m.value} onPress={() => setPaymentMethod(m.value)} />
              ))}
            </View>
          </View>
        ) : null}

        <View style={{ gap: spacing.sm }} pointerEvents={readOnly ? 'none' : 'auto'}>
          <Text variant="subhead" color="textSecondary">
            Date
          </Text>
          <DateField value={date} onChange={setDate} />
        </View>

        <View pointerEvents={readOnly ? 'none' : 'auto'}>
          <TextField
            label="Notes (optional)"
            value={notes}
            onChangeText={setNotes}
            placeholder="Anything to remember"
            multiline
            maxLength={1000}
            leading={<NotebookPen size={18} color={colors.textTertiary} />}
          />
        </View>

        {household && !readOnly ? (
          <View style={{ borderRadius: 14, overflow: 'hidden', borderWidth: 1, borderColor: colors.border }}>
            <ListRow
              title={`Share with ${household.name}`}
              subtitle={
                share
                  ? conversion
                    ? `Counts as ${conversion} in ${household.name}’s totals (ECB rate for this date).`
                    : 'Visible in the Family view and household statement.'
                  : 'Only you can see this entry.'
              }
              switchValue={share}
              onSwitchChange={setShare}
              isLast
            />
          </View>
        ) : null}

        {!readOnly ? (
          <Button
            label={editingId ? 'Save changes' : type === 'debit' ? 'Save expense' : 'Save income'}
            variant={type === 'debit' ? 'debit' : 'credit'}
            onPress={() => void save()}
            loading={saving}
            fullWidth
          />
        ) : null}
        {editingId && !readOnly ? (
          <Button label="Delete entry" variant="ghost" icon={<Trash2 size={18} color={colors.danger} />} onPress={confirmDelete} />
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
