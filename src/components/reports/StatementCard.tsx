import { Download, Eye, FileText, Share2, Trash2 } from 'lucide-react-native';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { Button, Card, Money, Text } from '@/components/ui';
import type { StatementAction } from '@/hooks/useStatementActions';
import { layout, radii, spacing, useTheme } from '@/theme';
import type { MonthlyReport } from '@/types/domain';
import { formatMonthYear, formatStatementPeriod } from '@/utils/date';

export interface StatementCardProps {
  report: MonthlyReport;
  currency: string;
  busy: StatementAction | null;
  onPreview: () => void;
  onShare: () => void;
  onSave: () => void;
  onDelete: () => void;
}

/** One archived statement with Preview · Share with Family · Download. */
export function StatementCard({ report, currency, busy, onPreview, onShare, onSave, onDelete }: StatementCardProps) {
  const { colors } = useTheme();
  const net = report.total_credit - report.total_debit;
  const disabled = busy !== null;

  return (
    <Card>
      <View style={{ gap: spacing.lg }}>
        <Pressable onPress={onPreview} disabled={disabled} accessibilityRole="button" accessibilityLabel={`Open ${formatMonthYear(report.period_start)} statement`}>
          <View style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}>
            <View style={{ width: 44, height: 52, borderRadius: radii.sm, backgroundColor: colors.debitSurface, alignItems: 'center', justifyContent: 'center' }}>
              {busy === 'preview' ? <ActivityIndicator color={colors.debit} /> : <FileText size={22} color={colors.debit} />}
              <Text style={{ fontSize: 8, fontWeight: '800', color: colors.debit, marginTop: 1 }}>PDF</Text>
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="bodyStrong" numberOfLines={1}>
                {report.is_auto_generated ? formatMonthYear(report.period_start) : 'Custom range'}
              </Text>
              <Text variant="caption" color="textSecondary">
                {formatStatementPeriod({ start: report.period_start, end: report.period_end })}
              </Text>
              <Text variant="caption" color="textTertiary">
                {report.transaction_count} {report.transaction_count === 1 ? 'entry' : 'entries'} · {report.scope === 'household' ? 'Family' : 'Personal'}
              </Text>
            </View>
            <Pressable onPress={onDelete} disabled={disabled} hitSlop={layout.hitSlop} accessibilityRole="button" accessibilityLabel="Delete statement">
              {busy === 'delete' ? <ActivityIndicator color={colors.textTertiary} /> : <Trash2 size={18} color={colors.textTertiary} />}
            </Pressable>
          </View>
        </Pressable>

        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          {[
            { label: 'Income', node: <Money amount={report.total_credit} currency={currency} type="credit" size="caption" /> },
            { label: 'Spent', node: <Money amount={report.total_debit} currency={currency} type="debit" size="caption" /> },
            { label: 'Net', node: <Money amount={net} currency={currency} size="caption" color={net >= 0 ? 'credit' : 'debit'} /> },
            { label: 'Closing', node: <Money amount={report.closing_balance} currency={currency} size="caption" /> },
          ].map((m) => (
            <View key={m.label} style={{ gap: 2 }}>
              <Text variant="caption" color="textTertiary">
                {m.label}
              </Text>
              {m.node}
            </View>
          ))}
        </View>

        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <Button
            label="Share with Family"
            size="md"
            icon={busy === 'share' ? undefined : <Share2 size={16} color={colors.textOnAccent} />}
            loading={busy === 'share'}
            disabled={disabled && busy !== 'share'}
            onPress={onShare}
            style={{ flex: 1.4 }}
          />
          <Button label="View" size="md" variant="secondary" icon={<Eye size={16} color={colors.textPrimary} />} disabled={disabled} onPress={onPreview} style={{ flex: 1 }} />
          <Button
            label="Save"
            size="md"
            variant="secondary"
            icon={busy === 'save' ? undefined : <Download size={16} color={colors.textPrimary} />}
            loading={busy === 'save'}
            disabled={disabled && busy !== 'save'}
            onPress={onSave}
            style={{ flex: 1 }}
          />
        </View>
      </View>
    </Card>
  );
}
