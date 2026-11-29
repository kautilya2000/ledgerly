import { test } from 'node:test';
import assert from 'node:assert/strict';

const R = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const { buildStatementHtml, escapeHtml, statementFileName, pageSizeFor, categoryChartSvg, statementTitle } = await import(
  `${R}/src/domain/statementHtml.ts`
);

const base = {
  appName: 'Ledgerly',
  holderName: 'Alex Morgan',
  householdName: null,
  period: { start: '2026-11-01', end: '2026-11-30' },
  isMonthly: true,
  generatedAt: new Date(2026, 11, 1, 9, 0),
  currency: 'USD',
  reference: 'LDG-2026-11-P',
  summary: { openingBalance: 1000, totalCredit: 4500, totalDebit: 68.4, netSavings: 4431.6, closingBalance: 5431.6, savingsRate: 98.5, transactionCount: 3 },
  spending: [
    { name: 'Fuel', total: 50, percentage: 73.1, count: 1, color: '#F59E0B' },
    { name: 'Medication', total: 18.4, percentage: 26.9, count: 1, color: '#14B8A6' },
  ],
  income: [{ name: 'Salary', total: 4500, percentage: 100, count: 1, color: '#22C55E' }],
  transactions: [
    { date: '2026-11-01', type: 'credit', counterparty: 'Acme Corp', category: 'Salary', via: 'voice', amount: 4500 },
    { date: '2026-11-03', type: 'debit', counterparty: "Sam's Club", category: 'Fuel', via: 'voice', amount: 50 },
    { date: '2026-11-07', type: 'debit', counterparty: 'CVS Pharmacy', category: 'Medication', via: 'manual', amount: 18.4, notes: 'Allergy pills' },
  ],
};

test('statement contains every required section', () => {
  const html = buildStatementHtml(base);
  for (const needle of [
    'Ledgerly',
    'Personal Financial Statement',
    'Alex Morgan',
    'November 1 – November 30, 2026',
    'Opening balance',
    'Salary credited',
    'Debit expenses',
    'Net savings',
    'Closing balance',
    'Spending by category',
    '<svg class="chart"',
    'Transaction ledger',
    'Merchant / Source',
    'Entry',
  ]) {
    assert.ok(html.includes(needle), `missing: ${needle}`);
  }
  assert.ok(html.includes('+$4,500.00'));
  assert.ok(html.includes('−$68.40'));
  assert.ok(html.includes('Savings rate 98.5%'));
  assert.ok(html.includes('Allergy pills'));
});

test('running balance ends at the closing balance', () => {
  const html = buildStatementHtml(base);
  // 1000 + 4500 - 50 - 18.40 = 5431.60, shown in the last ledger row and the footer.
  const occurrences = html.split('$5,431.60').length - 1;
  assert.ok(occurrences >= 3, `closing balance shown ${occurrences} times`);
  assert.ok(html.includes('$5,500.00')); // after salary
  assert.ok(html.includes('$5,450.00')); // after fuel
});

test('user text is escaped', () => {
  const html = buildStatementHtml({
    ...base,
    holderName: '<script>alert(1)</script>',
    transactions: [{ ...base.transactions[1], counterparty: 'Tom & Jerry"s <b>' }],
    spending: [{ ...base.spending[0], name: '<img src=x onerror=1>', color: 'red;background:url(x)' }],
  });
  assert.ok(!html.includes('<script>alert'));
  assert.ok(html.includes('&lt;script&gt;'));
  assert.ok(html.includes('Tom &amp; Jerry&quot;s &lt;b&gt;'));
  assert.ok(!html.includes('<img src=x'));
  assert.ok(!html.includes('url(x)'), 'unsafe colors are replaced');
  assert.equal(escapeHtml(`'"<>&`), '&#39;&quot;&lt;&gt;&amp;');
});

test('family statements show who logged each entry', () => {
  const html = buildStatementHtml({
    ...base,
    householdName: 'The Morgan Family',
    transactions: base.transactions.map((t) => ({ ...t, author: 'Sam' })),
  });
  assert.ok(html.includes('Family Financial Statement'));
  assert.ok(html.includes('Logged by'));
  assert.ok(html.includes('Prepared for Alex Morgan'));
  assert.equal(statementTitle({ householdName: null, isMonthly: false }), 'Personal Financial Report');
});

test('converted family entries show the original amount and rate', () => {
  const html = buildStatementHtml({
    ...base,
    householdName: 'The Morgan Family',
    transactions: [{ ...base.transactions[1], amount: 54.95, original: { amount: 50, currency: 'EUR', rate: 1.099 }, author: 'Max' }],
  });
  assert.ok(html.includes('\u2212$54.95'));
  assert.ok(/(€50\.00|50,00\s€) at 1\.0990/.test(html), 'original amount and rate are listed');
  assert.ok(html.includes('converted at the ECB reference rate'));
});

test('empty period renders placeholders, not broken tables', () => {
  const html = buildStatementHtml({ ...base, spending: [], income: [], transactions: [] });
  assert.ok(html.includes('No transactions in this period.'));
  assert.ok(html.includes('No expenses in this period.'));
  assert.equal(categoryChartSvg([], 'USD'), '');
});

test('file names and page sizes', () => {
  assert.equal(statementFileName('Ledgerly', base.period, true, 'Personal'), 'Ledgerly_Statement_2026-11_Personal.pdf');
  assert.equal(
    statementFileName('Ledgerly', { start: '2026-09-01', end: '2026-11-15' }, false, "The O'Brien Family"),
    'Ledgerly_Statement_2026-09-01_to_2026-11-15_The-O-Brien-Family.pdf',
  );
  assert.deepEqual(pageSizeFor('USD'), { width: 612, height: 792 });
  assert.deepEqual(pageSizeFor('INR'), { width: 595, height: 842 });
});
