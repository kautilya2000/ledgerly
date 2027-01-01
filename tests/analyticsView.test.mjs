/** Analytics: figures only ever appear under the month and ledger they belong to. */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

const { analyticsView } = await import('../src/domain/analyticsView.ts');

const NOVEMBER = { start: '2026-11-01', end: '2026-11-30' };
const DECEMBER = { start: '2026-12-01', end: '2026-12-31' };
const OFFLINE = 'You appear to be offline.';

const summary = (totalCredit, totalDebit, transactionCount) => ({
  openingBalance: 0,
  totalCredit,
  totalDebit,
  netSavings: totalCredit - totalDebit,
  closingBalance: totalCredit - totalDebit,
  savingsRate: 0,
  transactionCount,
});
const TREND = [
  { month: '2026-11-01', credit: 0, debit: 20 },
  { month: '2026-12-01', credit: 1000, debit: 200 },
];
const DECEMBER_LOADED = {
  ledger: 'personal:me',
  range: DECEMBER,
  summary: summary(1000, 200, 2),
  breakdown: [
    {
      categoryId: 'c1',
      slug: 'dining',
      name: 'Dining',
      icon: 'utensils',
      color: '#000',
      total: 200,
      percentage: 100,
      count: 1,
    },
  ],
  trend: TREND,
  topMerchants: [{ merchant: 'Lunch', domain: null, categorySlug: 'dining', total: 200, count: 1 }],
};

const december = { ledger: 'personal:me', range: DECEMBER, id: 'dec-1' };
const november = { ledger: 'personal:me', range: NOVEMBER, id: 'nov-1' };

const assertNoFigures = (view) => {
  assert.equal(view.summary, null);
  assert.deepEqual(view.breakdown, []);
  assert.deepEqual(view.topMerchants, []);
};
const assertDecember = (view) => {
  assert.deepEqual(view.summary, DECEMBER_LOADED.summary);
  assert.deepEqual(view.breakdown, DECEMBER_LOADED.breakdown);
  assert.deepEqual(view.topMerchants, DECEMBER_LOADED.topMerchants);
};

describe('Analytics figures', () => {
  test('a month shows its own figures once they arrive', () => {
    const view = analyticsView(december, DECEMBER_LOADED, { id: 'dec-1', error: null });
    assertDecember(view);
    assert.deepEqual(view.trend, TREND);
    assert.equal(view.loading, false);
    assert.equal(view.error, null);
  });

  test('while another month loads, the last month is not shown under its name', () => {
    const view = analyticsView(november, DECEMBER_LOADED, { id: 'dec-1', error: null });
    assertNoFigures(view);
    assert.equal(view.loading, true);
  });

  test('when another month cannot be loaded, the last month is not shown under its name', () => {
    const view = analyticsView(november, DECEMBER_LOADED, { id: 'nov-1', error: OFFLINE });
    assertNoFigures(view);
    assert.equal(view.loading, false);
    assert.equal(view.error, OFFLINE);
  });

  test('the six-month chart names its own months, so it stays when the month changes', () => {
    assert.deepEqual(analyticsView(november, DECEMBER_LOADED, { id: 'dec-1', error: null }).trend, TREND);
    assert.deepEqual(analyticsView(november, DECEMBER_LOADED, { id: 'nov-1', error: OFFLINE }).trend, TREND);
  });

  test('a failed refresh keeps the figures of the month that is showing', () => {
    const view = analyticsView({ ...december, id: 'dec-2' }, DECEMBER_LOADED, { id: 'dec-2', error: OFFLINE });
    assertDecember(view);
    assert.equal(view.error, OFFLINE);
  });

  test('going back from a month that failed brings the earlier figures back', () => {
    const view = analyticsView({ ...december, id: 'dec-2' }, DECEMBER_LOADED, { id: 'nov-1', error: OFFLINE });
    assertDecember(view);
    assert.equal(view.loading, true);
    assert.equal(view.error, null, 'November’s error does not show on December');
  });

  test('switching between Personal and Family drops everything, the chart included', () => {
    const family = { ledger: 'household:home', range: DECEMBER, id: 'fam-1' };
    for (const settled of [
      { id: 'dec-1', error: null },
      { id: 'fam-1', error: OFFLINE },
    ]) {
      const view = analyticsView(family, DECEMBER_LOADED, settled);
      assertNoFigures(view);
      assert.deepEqual(view.trend, []);
    }
  });

  test('a month without entries is told apart from a month that never loaded', () => {
    const empty = { ...DECEMBER_LOADED, range: NOVEMBER, summary: summary(0, 0, 0), breakdown: [], topMerchants: [] };
    assert.equal(analyticsView(november, empty, { id: 'nov-1', error: null }).summary?.transactionCount, 0);
    assert.equal(analyticsView(november, null, { id: 'nov-1', error: OFFLINE }).summary, null);
  });

  test('the first load has nothing to show yet', () => {
    const view = analyticsView(december, null, null);
    assertNoFigures(view);
    assert.deepEqual(view.trend, []);
    assert.equal(view.loading, true);
    assert.equal(view.error, null);
  });
});
