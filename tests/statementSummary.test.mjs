import { test } from 'node:test';
import assert from 'node:assert/strict';

const R = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const { statementMatchesLedger, totalsFromSummary } = await import(`${R}/src/domain/statementSummary.ts`);

const stored = { opening_balance: 0, total_credit: 2700, total_debit: 135, closing_balance: 2565, transaction_count: 4 };
const live = (over = {}) => ({
  openingBalance: 0,
  totalCredit: 2700,
  totalDebit: 135,
  netSavings: 2565,
  closingBalance: 2565,
  savingsRate: 95,
  transactionCount: 4,
  ...over,
});

test('a statement matches when the ledger has the same totals (string numerics too)', () => {
  assert.equal(statementMatchesLedger(stored, live()), true);
  assert.equal(statementMatchesLedger({ ...stored, total_debit: '135.00' }, live()), true);
  assert.equal(statementMatchesLedger(stored, live({ totalDebit: 135.004 })), true); // same cents
});

test('clearing entries makes a statement out of date', () => {
  assert.equal(statementMatchesLedger(stored, live({ totalCredit: 0, totalDebit: 0, closingBalance: 0, transactionCount: 0 })), false);
});

test('any single changed figure counts (opening balance carries forward, counts matter)', () => {
  assert.equal(statementMatchesLedger(stored, live({ openingBalance: 50 })), false);
  assert.equal(statementMatchesLedger(stored, live({ transactionCount: 3 })), false);
  assert.equal(statementMatchesLedger(stored, live({ closingBalance: 2564.99 })), false);
});

test('totalsFromSummary maps to the stored columns', () => {
  assert.deepEqual(totalsFromSummary(live({ totalDebit: 0, closingBalance: 2700, transactionCount: 1 })), {
    opening_balance: 0,
    total_credit: 2700,
    total_debit: 0,
    closing_balance: 2700,
    transaction_count: 1,
  });
});
