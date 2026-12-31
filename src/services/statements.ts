import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import { resolveCategoryVisual } from '@/domain/categoryEngine';
import { amountForScope } from '@/domain/currency';
import { safeFileName } from '@/domain/safeValues';
import { statementMatchesLedger, totalsFromSummary } from '@/domain/statementSummary';
import {
  buildStatementHtml,
  pageSizeFor,
  statementFileName,
  statementTitle,
  type StatementCategoryRow,
  type StatementData,
} from '@/domain/statementHtml';
import { env } from '@/lib/env';
import { supabase } from '@/lib/supabase';
import { lightTheme } from '@/theme';
import type { TransactionType } from '@/types/database';
import type { CategoryBreakdownRow, DateRange, MonthlyReport, Transaction } from '@/types/domain';
import { formatMonthYear } from '@/utils/date';

import { fetchCategoryBreakdown, fetchPeriodSummary } from './analytics';
import { AppError, toAppError } from './errors';
import { listTransactions, type LedgerScope } from './transactions';

export interface StatementContext {
  scope: LedgerScope;
  /** Signed-in user (owner of the report row). */
  userId: string;
  holderName: string;
  household: { id: string; name: string; currency: string } | null;
  currency: string;
}

const PAGE = 500;
const MAX_ROWS = 5000;
const ANDROID_DIR_KEY = 'ledgerly.reports.android-directory';

/** App-private folder for statements. On iOS it's visible in Files → On My iPhone → Ledgerly. */
function reportsDirectory(): Directory {
  const dir = new Directory(Paths.document, 'statements');
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return dir;
}

export function localStatementFile(fileName: string): File {
  return new File(reportsDirectory(), safeFileName(fileName));
}

/**
 * Delete the PDFs saved on this phone. Used on sign-out: file names don't say
 * whose statement it is, so the next person to sign in could be shown this
 * account's. They're rebuilt from the ledger when opened again.
 */
export function clearLocalStatements(): void {
  const dir = new Directory(Paths.document, 'statements');
  if (dir.exists) dir.delete();
}

export function reportLabel(
  report: Pick<MonthlyReport, 'is_auto_generated' | 'period_start' | 'period_end' | 'scope'>,
): string {
  const kind = report.scope === 'household' ? 'Family Financial Report' : 'Personal Financial Report';
  return report.is_auto_generated
    ? `${formatMonthYear(report.period_start)} ${kind}`
    : `${kind} (${report.period_start} – ${report.period_end})`;
}

async function allTransactions(scope: LedgerScope, range: DateRange): Promise<Transaction[]> {
  const rows: Transaction[] = [];
  let after: Transaction | undefined;
  while (rows.length < MAX_ROWS) {
    const page = await listTransactions(scope, { range, limit: PAGE, after });
    rows.push(...page);
    if (page.length < PAGE) break;
    after = page[page.length - 1];
  }
  return rows;
}

function categoryRows(rows: CategoryBreakdownRow[], type: TransactionType): StatementCategoryRow[] {
  return rows.map((r) => {
    const visual = resolveCategoryVisual({
      type,
      categorySlug: r.slug,
      categoryName: r.name,
      categoryIcon: r.icon,
      categoryColor: r.color,
    });
    return {
      name: r.name,
      total: r.total,
      percentage: r.percentage,
      count: r.count,
      color: lightTheme.colors.category[visual.hue].solid,
    };
  });
}

/** Collect everything the statement shows (RLS-scoped queries). */
export async function gatherStatementData(
  ctx: StatementContext,
  range: DateRange,
  isMonthly: boolean,
): Promise<StatementData> {
  const householdId = ctx.scope.kind === 'household' ? ctx.scope.householdId : null;
  const [summary, spending, income, txs] = await Promise.all([
    fetchPeriodSummary(range, householdId),
    fetchCategoryBreakdown(range, householdId, 'debit'),
    fetchCategoryBreakdown(range, householdId, 'credit'),
    allTransactions(ctx.scope, range),
  ]);

  return {
    appName: env.appName,
    holderName: ctx.holderName,
    householdName: householdId ? (ctx.household?.name ?? 'Household') : null,
    period: range,
    isMonthly,
    generatedAt: new Date(),
    currency: ctx.currency,
    summary,
    spending: categoryRows(spending, 'debit'),
    income: categoryRows(income, 'credit'),
    // Oldest first, like a bank statement.
    transactions: [...txs].reverse().map((t) => {
      const converted = householdId !== null && t.currency !== ctx.currency && t.household_amount !== null;
      return {
        date: t.transaction_date,
        type: t.type,
        counterparty: (t.type === 'debit' ? t.merchant : t.source) ?? null,
        category: t.category.name,
        via: t.created_via,
        // Family statements are in the household currency.
        amount: householdId !== null ? amountForScope(t, 'household') : t.amount,
        author: t.author?.full_name ?? null,
        notes: t.notes,
        original: converted ? { amount: t.amount, currency: t.currency, rate: t.fx_rate ?? 1 } : null,
      };
    }),
    reference: `${env.appName.slice(0, 3).toUpperCase()}-${isMonthly ? range.start.slice(0, 7) : `${range.start}-${range.end}`}-${householdId ? 'H' : 'P'}`,
  };
}

/** Render HTML → PDF with expo-print and store it under its final name. */
async function renderPdf(data: StatementData, fileName: string): Promise<File> {
  const { uri } = await Print.printToFileAsync({ html: buildStatementHtml(data), ...pageSizeFor(data.currency) });
  const target = localStatementFile(fileName);
  if (target.exists) target.delete();
  await new File(uri).move(target);
  return target;
}

function scopeLabel(ctx: StatementContext): string {
  return ctx.scope.kind === 'household' ? (ctx.household?.name ?? 'Family') : 'Personal';
}

/**
 * Generate a statement, save it on the device and record it in the archive.
 * For monthly statements a second call for the same month (another device,
 * double tap) returns the existing archive row instead of duplicating it.
 */
export async function generateStatement(
  ctx: StatementContext,
  range: DateRange,
  { isMonthly }: { isMonthly: boolean },
): Promise<{ report: MonthlyReport; file: File }> {
  try {
    const data = await gatherStatementData(ctx, range, isMonthly);
    const fileName = statementFileName(env.appName, range, isMonthly, scopeLabel(ctx));
    const file = await renderPdf(data, fileName);
    const householdId = ctx.scope.kind === 'household' ? ctx.scope.householdId : null;

    const row = {
      scope: householdId ? ('household' as const) : ('personal' as const),
      household_id: householdId,
      period_start: range.start,
      period_end: range.end,
      is_auto_generated: isMonthly,
      opening_balance: data.summary.openingBalance,
      total_credit: data.summary.totalCredit,
      total_debit: data.summary.totalDebit,
      closing_balance: data.summary.closingBalance,
      transaction_count: data.summary.transactionCount,
      file_name: fileName,
    };
    const { data: inserted, error } = await supabase.from('monthly_reports').insert(row).select('*').single();
    if (!error) return { report: normalizeReport(inserted), file };

    if (error.code === '23505' && isMonthly) {
      const existing = await findMonthlyReport(ctx, range.start);
      if (existing) return { report: existing, file };
    }
    throw toAppError(error);
  } catch (error) {
    throw toAppError(error, 'Couldn’t create the statement. Please try again.');
  }
}

function normalizeReport(r: MonthlyReport): MonthlyReport {
  return {
    ...r,
    opening_balance: Number(r.opening_balance),
    total_credit: Number(r.total_credit),
    total_debit: Number(r.total_debit),
    closing_balance: Number(r.closing_balance),
  };
}

/** The auto-generated statement for a month, if this user already has one. */
export async function findMonthlyReport(ctx: StatementContext, periodStart: string): Promise<MonthlyReport | null> {
  let query = supabase
    .from('monthly_reports')
    .select('*')
    .eq('user_id', ctx.userId)
    .eq('is_auto_generated', true)
    .eq('period_start', periodStart);
  query =
    ctx.scope.kind === 'household' ? query.eq('household_id', ctx.scope.householdId) : query.is('household_id', null);
  const { data, error } = await query.maybeSingle();
  if (error) throw toAppError(error);
  return data ? normalizeReport(data) : null;
}

/**
 * The PDF for an archived report. Statements are rebuilt from the ledger when
 * the file isn't on this device (new phone, reinstall, generated elsewhere).
 */
export async function ensureStatementFile(ctx: StatementContext, report: MonthlyReport): Promise<File> {
  const file = localStatementFile(report.file_name);
  if (file.exists) return file;
  const range = { start: report.period_start, end: report.period_end };
  const scopeCtx: StatementContext =
    report.household_id && ctx.household?.id === report.household_id
      ? { ...ctx, scope: { kind: 'household', householdId: report.household_id }, currency: ctx.household.currency }
      : report.household_id
        ? { ...ctx, scope: { kind: 'household', householdId: report.household_id } }
        : { ...ctx, scope: { kind: 'personal', userId: report.user_id } };
  const data = await gatherStatementData(scopeCtx, range, report.is_auto_generated);
  return renderPdf(data, report.file_name);
}

/** Open the PDF in the system viewer (Quick Look / Android PDF app), or the print preview as a fallback. */
export async function previewStatement(file: File, title: string): Promise<void> {
  try {
    if (await file.canPreview({ mimeType: 'application/pdf' })) {
      await file.preview({ title, mimeType: 'application/pdf' });
      return;
    }
  } catch {
    // fall through to print preview
  }
  await Print.printAsync({ uri: file.uri });
}

/** Native share sheet: WhatsApp, Mail, Messages, AirDrop, Telegram… */
export async function shareStatement(file: File, title: string): Promise<void> {
  if (!(await Sharing.isAvailableAsync()))
    throw new AppError('share_unavailable', 'Sharing isn’t available on this device.');
  await Sharing.shareAsync(file.uri, {
    mimeType: 'application/pdf',
    UTI: 'com.adobe.pdf',
    dialogTitle: `Share ${title}`,
  });
}

/**
 * Save a copy where the user can find it:
 *  - Android: a folder they pick once (e.g. Downloads), remembered afterwards.
 *  - iOS: statements already live in Files → On My iPhone → Ledgerly; the share
 *    sheet's "Save to Files" lets them pick another location.
 * Returns a short description of where it went, or null if cancelled.
 */
export async function saveStatementToDevice(file: File, title: string): Promise<string | null> {
  if (Platform.OS !== 'android') {
    await shareStatement(file, title);
    return null;
  }
  const remembered = (await AsyncStorage.getItem(ANDROID_DIR_KEY)) ?? undefined;
  let dir: Directory;
  try {
    dir = await Directory.pickDirectoryAsync(remembered);
  } catch {
    return null; // picker cancelled
  }
  await AsyncStorage.setItem(ANDROID_DIR_KEY, dir.uri).catch(() => undefined);
  const copy = dir.createFile(file.name.replace(/\.pdf$/i, ''), 'application/pdf');
  await copy.write(await file.bytes());
  return 'Saved to the folder you chose';
}

/**
 * Bring saved statements back in line with the ledger. A statement stores its
 * totals and caches its PDF when it's made, so clearing, deleting, editing or
 * a family member's new entry can leave it showing old amounts. For each
 * statement this re-reads the period summary (one RPC) and, if anything
 * changed, corrects the totals (in the database when it's the user's own row;
 * RLS doesn't allow updating others') and deletes the cached PDF so it's
 * rebuilt from current entries the next time it's opened.
 */
export async function healStatements(
  reports: MonthlyReport[],
  userId: string,
): Promise<{ reports: MonthlyReport[]; changed: number }> {
  const out = [...reports];
  let changed = 0;
  const BATCH = 4;
  for (let i = 0; i < reports.length; i += BATCH) {
    await Promise.all(
      reports.slice(i, i + BATCH).map(async (report, j) => {
        try {
          const live = await fetchPeriodSummary(
            { start: report.period_start, end: report.period_end },
            report.household_id,
          );
          if (statementMatchesLedger(report, live)) return;
          const totals = totalsFromSummary(live);
          out[i + j] = { ...report, ...totals };
          changed += 1;
          const file = localStatementFile(report.file_name);
          if (file.exists) file.delete();
          if (report.user_id === userId) {
            await supabase.from('monthly_reports').update(totals).eq('id', report.id);
          }
        } catch {
          // Leave this one as it was; the next load tries again.
        }
      }),
    );
  }
  return { reports: out, changed };
}

export async function deleteStatement(report: MonthlyReport): Promise<void> {
  const { error } = await supabase.from('monthly_reports').delete().eq('id', report.id);
  if (error) throw toAppError(error);
  const file = localStatementFile(report.file_name);
  if (file.exists) file.delete();
}

export { statementTitle };
