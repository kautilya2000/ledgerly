import { addMonths, format, startOfMonth } from 'date-fns';
import { router, useFocusEffect } from 'expo-router';
import { BellRing, CalendarRange, FileText, Sparkles } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Alert, Linking, RefreshControl, View } from 'react-native';

import { MonthHistoryCard } from '@/components/reports/MonthHistoryCard';
import { StatementCard } from '@/components/reports/StatementCard';
import { Button, Card, InlineMessage, ListRow, Screen, Text } from '@/components/ui';
import { useLedgerScope } from '@/hooks/useLedgerScope';
import { useMonthHistory } from '@/hooks/useMonthHistory';
import { useStatementActions } from '@/hooks/useStatementActions';
import { useStatementContext } from '@/hooks/useStatementContext';
import { useTabBarInset } from '@/hooks/useTabBarInset';
import { toAppError } from '@/services/errors';
import {
  cancelMonthlyStatementReminder,
  getNotificationPermission,
  requestNotificationPermission,
  scheduleMonthlyStatementReminder,
  type NotificationPermission,
} from '@/services/notifications';
import { shareStatement, ensureStatementFile, reportLabel } from '@/services/statements';
import { useActiveHousehold } from '@/stores/householdStore';
import { useSessionStore } from '@/stores/sessionStore';
import { useStatementStore } from '@/stores/statementStore';
import { toast } from '@/stores/toastStore';
import { radii, spacing, useTheme } from '@/theme';
import { currentMonthRange, formatMonthYear, today } from '@/utils/date';

/**
 * Monthly history (tap a month for its entries), then the statement archive: every 1st-of-the-month PDF plus custom ranges, with
 * View · Share with Family · Save, the monthly schedule toggle, and a
 * custom-range generator.
 */
export default function ReportsScreen() {
  const { colors } = useTheme();
  const bottomInset = useTabBarInset();
  const { scope, isFamily, currency } = useLedgerScope();
  const ctx = useStatementContext();
  const household = useActiveHousehold();
  const enabled = useSessionStore((s) => s.profile?.monthly_report_enabled ?? true);
  const updateProfile = useSessionStore((s) => s.updateProfile);
  const reports = useStatementStore((s) => s.reports);
  const loading = useStatementStore((s) => s.loading);
  const error = useStatementStore((s) => s.error);
  const load = useStatementStore((s) => s.load);
  const actions = useStatementActions();
  const history = useMonthHistory();
  const [permission, setPermission] = useState<NotificationPermission | null>(null);
  const [generatingNow, setGeneratingNow] = useState(false);
  const nextStatement = startOfMonth(addMonths(new Date(), 1));

  const refresh = useCallback(() => {
    if (scope) void load(scope);
    getNotificationPermission()
      .then(setPermission)
      .catch(() => undefined);
  }, [scope, load]);

  // Reload (and correct out-of-date statements) every time the tab is shown,
  // e.g. right after clearing entries in Profile.
  useFocusEffect(refresh);

  const toggleMonthly = async (next: boolean) => {
    try {
      await updateProfile({ monthly_report_enabled: next });
      if (next) {
        if (await requestNotificationPermission()) await scheduleMonthlyStatementReminder();
      } else {
        await cancelMonthlyStatementReminder();
      }
      setPermission(await getNotificationPermission());
    } catch (e) {
      toast.error(toAppError(e).message);
    }
  };

  const enableNotifications = async () => {
    if (permission === 'denied') {
      Alert.alert(
        'Notifications are off',
        'Turn on notifications for this app in Settings to get the 1st-of-month reminder.',
        [
          { text: 'Not now', style: 'cancel' },
          { text: 'Open Settings', onPress: () => void Linking.openSettings() },
        ],
      );
      return;
    }
    if (await requestNotificationPermission()) {
      await scheduleMonthlyStatementReminder();
      toast.success('Reminder set for the 1st of every month at 9:00 AM');
    }
    setPermission(await getNotificationPermission());
  };

  /** "Month to date" statement in one tap; full flexibility lives on the custom range screen. */
  const generateMonthToDate = async () => {
    if (!ctx || generatingNow) return;
    setGeneratingNow(true);
    try {
      const range = { start: currentMonthRange().start, end: today() };
      const report = await useStatementStore.getState().generate(ctx, range, false);
      const file = await ensureStatementFile(ctx, report);
      await shareStatement(file, reportLabel(report));
    } catch (e) {
      toast.error(toAppError(e).message);
    } finally {
      setGeneratingNow(false);
    }
  };

  return (
    <Screen
      bottomInset={bottomInset}
      refreshControl={
        <RefreshControl
          refreshing={loading && reports.length > 0}
          onRefresh={() => {
            refresh();
            history.refresh();
          }}
          tintColor={colors.accent}
        />
      }
    >
      <View style={{ gap: spacing.xl }}>
        <View style={{ gap: spacing.xs }}>
          <Text variant="h1" accessibilityRole="header">
            Reports
          </Text>
          <Text variant="caption" color="textSecondary">
            {isFamily && household ? `${household.name} · family statements` : 'Personal statements'}
          </Text>
        </View>

        {/* Schedule */}
        <Card padding="none">
          <ListRow
            title="Monthly statement on the 1st"
            subtitle={
              enabled
                ? `Next: ${formatMonthYear(new Date())} statement on ${format(nextStatement, 'EEEE, MMMM d')} at 9:00 AM.`
                : 'Turn on to get last month’s statement automatically.'
            }
            icon={<Sparkles size={18} color={colors.accent} />}
            switchValue={enabled}
            onSwitchChange={(v) => void toggleMonthly(v)}
            isLast={!(enabled && permission !== 'granted')}
          />
          {enabled && permission !== null && permission !== 'granted' ? (
            <ListRow
              title="Allow the 1st-of-month reminder"
              subtitle="Statements are still created when you open the app; the notification just tells you they’re ready."
              icon={<BellRing size={18} color={colors.warning} />}
              iconBackground={colors.surfaceMuted}
              onPress={() => void enableNotifications()}
              isLast
            />
          ) : null}
        </Card>

        {/* Generate */}
        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          <Button
            label="Custom date range"
            size="md"
            variant="secondary"
            icon={<CalendarRange size={18} color={colors.textPrimary} />}
            onPress={() => router.push('/report-range')}
            style={{ flex: 1 }}
          />
          <Button
            label="Month to date"
            size="md"
            icon={generatingNow ? undefined : <FileText size={18} color={colors.textOnAccent} />}
            loading={generatingNow}
            onPress={() => void generateMonthToDate()}
            disabled={!ctx}
            style={{ flex: 1 }}
          />
        </View>

        {error ? <InlineMessage tone="error" message={error} /> : null}

        {/* Past months */}
        <View style={{ gap: spacing.md }}>
          <Text variant="h3">Monthly history</Text>
          {history.months ? (
            <MonthHistoryCard months={history.months} currency={currency} />
          ) : history.error ? (
            <InlineMessage tone="error" message={history.error} />
          ) : null}
        </View>

        {/* Archive */}
        <View style={{ gap: spacing.md }}>
          <Text variant="h3">PDF statements</Text>
          {reports.length === 0 && !loading ? (
            <View
              style={{
                alignItems: 'center',
                gap: spacing.md,
                paddingVertical: spacing.xxxl,
                borderRadius: radii.lg,
                borderWidth: 1,
                borderStyle: 'dashed',
                borderColor: colors.border,
              }}
            >
              <FileText size={32} color={colors.textTertiary} />
              <Text variant="bodyStrong">No statements yet</Text>
              <Text variant="caption" color="textSecondary" align="center" style={{ maxWidth: 280 }}>
                Your first monthly statement arrives on {format(nextStatement, 'MMMM d')}. You can create one for any
                date range now.
              </Text>
            </View>
          ) : (
            reports.map((r) => (
              <StatementCard
                key={r.id}
                report={r}
                currency={ctx?.currency ?? 'USD'}
                busy={actions.busy?.id === r.id ? actions.busy.action : null}
                onPreview={() => void actions.preview(r)}
                onShare={() => void actions.share(r)}
                onSave={() => void actions.save(r)}
                onDelete={() => void actions.remove(r)}
              />
            ))
          )}
        </View>

        <Text variant="caption" color="textTertiary" align="center">
          PDFs are stored on this device and rebuilt from your ledger if they’re missing (for example on a new phone).
        </Text>
      </View>
    </Screen>
  );
}
