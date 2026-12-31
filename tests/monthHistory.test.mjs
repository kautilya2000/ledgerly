/** Reports → Monthly history: which months are listed, and what opening one shows. */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

const { monthFromParam, monthsWithEntries } = await import('../src/domain/monthHistory.ts');

const NEW_YEARS_DAY = new Date(2027, 0, 1, 9, 0);
const NEW_YEARS_EVE = new Date(2026, 11, 31, 20, 0);
/** As the server sends it: oldest first, one row per month, empty ones included. */
const TREND = [
  { month: '2026-10-01', credit: 900, debit: 0 },
  { month: '2026-11-01', credit: 0, debit: 0 },
  { month: '2026-12-01', credit: 1000, debit: 250.5 },
  { month: '2027-01-01', credit: 0, debit: 0 },
];

describe('Monthly history', () => {
  test('last month is listed first on the 1st, before anything new is logged', () => {
    const months = monthsWithEntries(TREND, NEW_YEARS_DAY);
    assert.deepEqual(months[0], {
      key: '2026-12',
      start: '2026-12-01',
      credit: 1000,
      debit: 250.5,
      isCurrent: false,
    });
  });

  test('months without entries are left out', () => {
    assert.deepEqual(
      monthsWithEntries(TREND, NEW_YEARS_DAY).map((m) => m.key),
      ['2026-12', '2026-10'],
    );
  });

  test('the month in progress is marked as such', () => {
    assert.deepEqual(
      monthsWithEntries(TREND, NEW_YEARS_EVE).map((m) => [m.key, m.isCurrent]),
      [
        ['2026-12', true],
        ['2026-10', false],
      ],
    );
  });

  test('opening a month covers its first to its last day', () => {
    assert.deepEqual(monthFromParam('2026-12'), { start: '2026-12-01', end: '2026-12-31' });
    assert.deepEqual(monthFromParam('2028-02'), { start: '2028-02-01', end: '2028-02-29' });
  });

  test('anything else in the link shows all activity', () => {
    for (const bad of [
      undefined,
      '',
      '2026-13',
      '2026-00',
      '2026-1',
      '2026-12-01',
      'december',
      ['2026-12', '2026-11'],
    ]) {
      assert.equal(monthFromParam(bad), null, String(bad));
    }
  });
});
