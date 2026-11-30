import type { DateRange, PeriodSummary } from '@/types/domain';
import { formatMoney } from '@/utils/currency';
import { formatShortDate, formatStatementPeriod } from '@/utils/date';

/**
 * Bank-statement style HTML for expo-print (WebKit on iOS, Chromium WebView on
 * Android). Pure function so it can be unit-tested and previewed in a browser.
 * Every user-provided string is HTML-escaped.
 */

export interface StatementCategoryRow {
  name: string;
  total: number;
  percentage: number;
  count: number;
  /** Bar color (hex). */
  color: string;
}

export interface StatementLedgerRow {
  date: string;
  type: 'debit' | 'credit';
  counterparty: string | null;
  category: string;
  via: 'voice' | 'manual';
  amount: number;
  /** Who logged it (family statements only). */
  author?: string | null;
  notes?: string | null;
  /** Set when `amount` was converted from another currency (family statements). */
  original?: { amount: number; currency: string; rate: number } | null;
}

export interface StatementData {
  appName: string;
  holderName: string;
  /** Set for a household (family) statement. */
  householdName: string | null;
  period: DateRange;
  isMonthly: boolean;
  generatedAt: Date;
  currency: string;
  summary: PeriodSummary;
  spending: StatementCategoryRow[];
  income: StatementCategoryRow[];
  /** Chronological (oldest first). */
  transactions: StatementLedgerRow[];
  /** Statement reference shown in the header, e.g. "LDG-2026-11-P". */
  reference: string;
}

export function escapeHtml(value: string | null | undefined): string {
  return (value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const SAFE_COLOR = /^#[0-9a-f]{3,8}$/i;
const color = (c: string) => (SAFE_COLOR.test(c) ? c : '#64748B');

/** Page size: US Letter for US/Canadian dollars, A4 elsewhere (points at 72 dpi). */
export function pageSizeFor(currency: string): { width: number; height: number } {
  return currency === 'USD' || currency === 'CAD' ? { width: 612, height: 792 } : { width: 595, height: 842 };
}

function money(amount: number, currency: string, sign?: 'credit' | 'debit') {
  return escapeHtml(formatMoney(amount, { currency, sign }));
}

/** Horizontal bar chart as inline SVG (renders identically in print on both platforms). */
export function categoryChartSvg(rows: StatementCategoryRow[], currency: string): string {
  if (rows.length === 0) return '';
  const shown = rows.slice(0, 10);
  const rowH = 26;
  const labelW = 150;
  const valueW = 130;
  const width = 520;
  const barMax = width - labelW - valueW - 10;
  const max = Math.max(...shown.map((r) => r.total), 1);
  const height = shown.length * rowH + 6;

  const bars = shown
    .map((r, i) => {
      const y = i * rowH + 4;
      const w = Math.max(2, (r.total / max) * barMax);
      return [
        `<text x="0" y="${y + 13}" class="lbl">${escapeHtml(r.name)}</text>`,
        `<rect x="${labelW}" y="${y + 2}" width="${barMax}" height="14" rx="4" fill="#F1F5F9"/>`,
        `<rect x="${labelW}" y="${y + 2}" width="${w.toFixed(1)}" height="14" rx="4" fill="${color(r.color)}"/>`,
        `<text x="${width}" y="${y + 13}" text-anchor="end" class="val">${money(r.total, currency)} · ${r.percentage.toFixed(1)}%</text>`,
      ].join('');
    })
    .join('');

  return `<svg class="chart" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" style="max-width:100%;height:auto" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Spending by category">${bars}</svg>`;
}

const CSS = `
  @page { margin: 36px 34px 44px; }
  * { box-sizing: border-box; }
  :root { color-scheme: light only; }
  html { background: #FFFFFF; }
  body { background: #FFFFFF; font-family: -apple-system, "SF Pro Text", "Helvetica Neue", Roboto, Arial, sans-serif; color: #0F172A; font-size: 10.5px; line-height: 1.45; margin: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .num { font-variant-numeric: tabular-nums; white-space: nowrap; }
  .header { display: flex; justify-content: space-between; align-items: flex-start; padding: 18px 20px; border-radius: 14px; background: linear-gradient(135deg, #1E1B4B 0%, #131A2A 60%, #0B0F19 100%); color: #F8FAFC; }
  .brand { display: flex; align-items: center; gap: 10px; }
  .brand h1 { font-size: 18px; margin: 0; letter-spacing: -0.3px; }
  .brand p { margin: 2px 0 0; color: #CBD5E1; font-size: 10px; letter-spacing: 1.2px; text-transform: uppercase; }
  .meta { text-align: right; font-size: 10px; color: #CBD5E1; }
  .meta strong { display: block; color: #F8FAFC; font-size: 12.5px; margin-bottom: 2px; }
  h2 { font-size: 12px; text-transform: uppercase; letter-spacing: 1px; color: #475569; margin: 22px 0 8px; }
  .cards { display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; margin-top: 16px; }
  .card { border: 1px solid #E2E8F0; border-radius: 10px; padding: 10px 11px; background: #FFFFFF; }
  .card .k { font-size: 8.5px; text-transform: uppercase; letter-spacing: 0.8px; color: #64748B; }
  .card .v { font-size: 14px; font-weight: 700; margin-top: 4px; }
  .card .s { font-size: 9px; color: #64748B; margin-top: 2px; }
  .credit { color: #059669; }
  .debit { color: #E11D48; }
  .card.highlight { background: #F8FAFC; border-color: #CBD5E1; }
  .chart { margin: 4px 0 6px; }
  .chart .lbl { font-size: 10.5px; fill: #334155; }
  .chart .val { font-size: 10px; fill: #475569; font-variant-numeric: tabular-nums; }
  table { width: 100%; border-collapse: collapse; }
  thead { display: table-header-group; }
  tr { page-break-inside: avoid; }
  th { text-align: left; font-size: 8.5px; text-transform: uppercase; letter-spacing: 0.7px; color: #64748B; border-bottom: 1.5px solid #CBD5E1; padding: 6px 6px; }
  td { padding: 6px 6px; border-bottom: 1px solid #EEF2F7; vertical-align: top; }
  td.r, th.r { text-align: right; }
  tbody tr:nth-child(even) td { background: #FAFBFD; }
  tfoot td { font-weight: 700; border-top: 1.5px solid #CBD5E1; border-bottom: none; background: #F8FAFC; }
  .dot { display: inline-block; width: 8px; height: 8px; border-radius: 2px; margin-right: 6px; vertical-align: middle; }
  .pill { display: inline-block; font-size: 8.5px; padding: 1px 6px; border-radius: 999px; background: #F1F5F9; color: #475569; }
  .pill.voice { background: #E4EFFA; color: #235A97; }
  .pill.cr { background: #ECFDF5; color: #047857; }
  .pill.dr { background: #FFF1F2; color: #BE123C; }
  .muted { color: #94A3B8; }
  .note { font-size: 9px; color: #64748B; }
  .two { display: grid; grid-template-columns: 1.4fr 1fr; gap: 18px; }
  .empty { padding: 18px; text-align: center; color: #94A3B8; border: 1px dashed #CBD5E1; border-radius: 10px; }
  .footer { margin-top: 22px; padding-top: 10px; border-top: 1px solid #E2E8F0; font-size: 8.5px; color: #94A3B8; display: flex; justify-content: space-between; }
`;

const BRAND_SVG = `<svg width="34" height="34" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2D6FB8"/><stop offset="1" stop-color="#2FAFC0"/></linearGradient></defs><rect width="100" height="100" rx="22.5" fill="url(#g)"/><g fill="#fff"><rect x="29.6" y="41.6" width="7.3" height="16.8" rx="3.6"/><rect x="40.8" y="33.8" width="7.3" height="32.5" rx="3.6"/><rect x="52" y="25.9" width="7.3" height="48.2" rx="3.6"/><rect x="63.2" y="37.1" width="7.3" height="25.8" rx="3.6"/></g></svg>`;

function categoryTable(rows: StatementCategoryRow[], currency: string, total: number, emptyText: string, heading: string): string {
  if (rows.length === 0) return `<div class="empty">${escapeHtml(emptyText)}</div>`;
  const body = rows
    .map(
      (r) => `<tr>
        <td><span class="dot" style="background:${color(r.color)}"></span>${escapeHtml(r.name)}</td>
        <td class="r num">${r.count}</td>
        <td class="r num">${money(r.total, currency)}</td>
        <td class="r num">${r.percentage.toFixed(1)}%</td>
      </tr>`,
    )
    .join('');
  return `<table>
    <thead><tr><th>${escapeHtml(heading)}</th><th class="r">Entries</th><th class="r">Amount</th><th class="r">Share</th></tr></thead>
    <tbody>${body}</tbody>
    <tfoot><tr><td>Total</td><td class="r num">${rows.reduce((n, r) => n + r.count, 0)}</td><td class="r num">${money(total, currency)}</td><td class="r num">100%</td></tr></tfoot>
  </table>`;
}

function ledgerTable(data: StatementData): string {
  const { transactions, currency, summary } = data;
  if (transactions.length === 0) return `<div class="empty">No transactions in this period.</div>`;
  const showAuthor = data.householdName !== null;
  let balance = summary.openingBalance;

  const rows = transactions
    .map((t) => {
      balance += t.type === 'credit' ? t.amount : -t.amount;
      const who = t.counterparty ? escapeHtml(t.counterparty) : '<span class="muted">—</span>';
      const notes = t.notes ? `<div class="note">${escapeHtml(t.notes)}</div>` : '';
      const original = t.original
        ? `<div class="note">${money(t.original.amount, t.original.currency)} at ${t.original.rate.toFixed(4)}</div>`
        : '';
      return `<tr>
        <td class="num">${escapeHtml(formatShortDate(t.date))}</td>
        <td><span class="pill ${t.type === 'credit' ? 'cr' : 'dr'}">${t.type === 'credit' ? 'Credit' : 'Debit'}</span></td>
        <td>${who}${notes}${original}</td>
        <td>${escapeHtml(t.category)}</td>
        <td><span class="pill ${t.via === 'voice' ? 'voice' : ''}">${t.via === 'voice' ? 'Voice' : 'Manual'}</span></td>
        ${showAuthor ? `<td>${escapeHtml(t.author ?? '—')}</td>` : ''}
        <td class="r num ${t.type}">${money(t.amount, currency, t.type)}</td>
        <td class="r num">${money(balance, currency)}</td>
      </tr>`;
    })
    .join('');

  return `<table>
    <thead><tr>
      <th>Date</th><th>Type</th><th>Merchant / Source</th><th>Category</th><th>Entry</th>${showAuthor ? '<th>Logged by</th>' : ''}
      <th class="r">Amount</th><th class="r">Balance</th>
    </tr></thead>
    <tbody>
      <tr><td colspan="${showAuthor ? 7 : 6}" class="muted">Opening balance</td><td class="r num">${money(summary.openingBalance, currency)}</td></tr>
      ${rows}
    </tbody>
    <tfoot><tr>
      <td colspan="${showAuthor ? 6 : 5}">Closing balance · ${transactions.length} ${transactions.length === 1 ? 'entry' : 'entries'}</td>
      <td class="r num"></td><td class="r num">${money(summary.closingBalance, currency)}</td>
    </tr></tfoot>
  </table>`;
}

export function statementTitle(data: Pick<StatementData, 'householdName' | 'isMonthly'>): string {
  const kind = data.householdName ? 'Family Financial' : 'Personal Financial';
  return `${kind} ${data.isMonthly ? 'Statement' : 'Report'}`;
}

export function buildStatementHtml(data: StatementData): string {
  const { summary, currency } = data;
  const title = statementTitle(data);
  const holder = data.householdName ? `${escapeHtml(data.householdName)}` : escapeHtml(data.holderName);
  const preparedFor = data.householdName ? `Prepared for ${escapeHtml(data.holderName)}` : 'Personal ledger';
  const generated = data.generatedAt.toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="color-scheme" content="light only" />
<title>${escapeHtml(`${data.appName} — ${title}`)}</title>
<style>${CSS}</style>
</head>
<body>
  <div class="header">
    <div class="brand">${BRAND_SVG}<div><h1>${escapeHtml(data.appName)}</h1><p>${escapeHtml(title)}</p></div></div>
    <div class="meta">
      <strong>${holder}</strong>
      ${preparedFor}<br/>
      Statement period: ${escapeHtml(formatStatementPeriod(data.period))}<br/>
      Ref ${escapeHtml(data.reference)} · ${escapeHtml(currency)}
    </div>
  </div>

  <div class="cards">
    <div class="card"><div class="k">Opening balance</div><div class="v num">${money(summary.openingBalance, currency)}</div></div>
    <div class="card"><div class="k">Salary credited</div><div class="v num credit">${money(summary.totalCredit, currency, 'credit')}</div></div>
    <div class="card"><div class="k">Debit expenses</div><div class="v num debit">${money(summary.totalDebit, currency, 'debit')}</div></div>
    <div class="card"><div class="k">Net savings</div><div class="v num ${summary.netSavings >= 0 ? 'credit' : 'debit'}">${money(summary.netSavings, currency)}</div><div class="s">Savings rate ${summary.savingsRate.toFixed(1)}%</div></div>
    <div class="card highlight"><div class="k">Closing balance</div><div class="v num">${money(summary.closingBalance, currency)}</div></div>
  </div>

  <h2>Spending by category</h2>
  ${categoryChartSvg(data.spending, currency)}
  <div class="two">
    <div>${categoryTable(data.spending, currency, summary.totalDebit, 'No expenses in this period.', 'Spending category')}</div>
    <div>
      ${categoryTable(data.income, currency, summary.totalCredit, 'No income in this period.', 'Income')}
    </div>
  </div>

  <h2>Transaction ledger</h2>
  ${ledgerTable(data)}

  <div class="footer">
    <span>Generated by ${escapeHtml(data.appName)} on ${escapeHtml(generated)}. Amounts in ${escapeHtml(currency)}; entries made in other currencies are converted at the ECB reference rate for their date.</span>
    <span>${escapeHtml(data.reference)}</span>
  </div>
</body>
</html>`;
}

/** "Ledgerly_Statement_2026-11_Personal.pdf" — safe for every file system and share target. */
export function statementFileName(appName: string, period: DateRange, isMonthly: boolean, scopeLabel: string): string {
  const clean = (s: string) => s.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'Ledger';
  const when = isMonthly ? period.start.slice(0, 7) : `${period.start}_to_${period.end}`;
  return `${clean(appName)}_Statement_${when}_${clean(scopeLabel)}.pdf`;
}
