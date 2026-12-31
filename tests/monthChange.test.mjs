/**
 * What happens when the calendar month changes while the app is still in
 * memory: the ledger store runs for real, with the server replaced by a fake.
 */
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { beforeEach, describe, test } from 'node:test';

const FAKES = {
  '@/services/analytics': 'export const fetchPeriodSummary = (...a) => globalThis.fakeServer.summary(...a);',
  '@/services/transactions': `
    export const listTransactions = async () => [];
    export const createTransaction = async () => ({});
    export const updateTransaction = async () => ({});
    export const restoreTransaction = async () => {};
    export const softDeleteTransaction = async () => {};`,
  '@/services/fx': 'export const getRate = async () => ({ rate: 1 });',
  './categoryStore': "export const resolveCategoryId = async () => 'c1';",
  './sessionStore': "export const useSessionStore = { getState: () => ({ user: { id: 'u1' } }) };",
};
register(
  'data:text/javascript,' +
    encodeURIComponent(`const FAKES = ${JSON.stringify(FAKES)};
      export async function resolve(s, c, next) {
        return FAKES[s] ? { url: 'data:text/javascript,' + encodeURIComponent(FAKES[s]), shortCircuit: true } : next(s, c);
      }`),
);

const { useLedgerStore } = await import('../src/stores/ledgerStore.ts');
const { createMissingStatements } = await import('../src/domain/statementCatchUp.ts');
const { followMonth } = await import('../src/utils/date.ts');

const NEW_YEARS_EVE = new Date(2026, 11, 31, 22, 0);
const NEW_YEARS_DAY = new Date(2027, 0, 1, 9, 1);
const PERSONAL = { kind: 'personal', userId: 'u1' };
const settled = () => new Promise((resolve) => setImmediate(resolve));

describe('Home totals', () => {
  let asked;
  let online;
  beforeEach(() => {
    asked = [];
    online = true;
    globalThis.fakeServer = {
      summary: async (range) => {
        asked.push(range.start);
        if (!online) throw new Error('No connection');
        return { totalCredit: range.start === '2026-12-01' ? 5000 : 0 };
      },
    };
    useLedgerStore.getState().reset();
  });
  const store = () => useLedgerStore.getState();

  test('reopening the app in a new month loads that month', async (t) => {
    t.mock.timers.enable({ apis: ['Date'], now: NEW_YEARS_EVE });
    await store().load(PERSONAL);
    assert.equal(store().summary.totalCredit, 5000);
    assert.equal(store().month, '2026-12-01');
    const version = store().version;

    t.mock.timers.setTime(NEW_YEARS_DAY.getTime());
    store().refreshIfNewMonth();
    await settled();
    assert.deepEqual(asked, ['2026-12-01', '2027-01-01']);
    assert.equal(store().summary.totalCredit, 0);
    assert.equal(store().month, '2027-01-01');
    // Analytics refetches when the version changes.
    assert.ok(store().version > version);
  });

  test('reopening it in the same month asks for nothing', async (t) => {
    t.mock.timers.enable({ apis: ['Date'], now: NEW_YEARS_EVE });
    await store().load(PERSONAL);
    store().refreshIfNewMonth();
    await settled();
    assert.equal(asked.length, 1);
  });

  test('without a connection it keeps the old month, and tries again next time', async (t) => {
    t.mock.timers.enable({ apis: ['Date'], now: NEW_YEARS_EVE });
    await store().load(PERSONAL);
    t.mock.timers.setTime(NEW_YEARS_DAY.getTime());

    online = false;
    store().refreshIfNewMonth();
    await settled();
    // December's totals must still be labelled December.
    assert.equal(store().month, '2026-12-01');
    assert.equal(store().summary.totalCredit, 5000);

    online = true;
    store().refreshIfNewMonth();
    await settled();
    assert.equal(store().month, '2027-01-01');
    assert.equal(store().error, null);
  });

  test('signed out, it asks for nothing', async () => {
    store().refreshIfNewMonth();
    await settled();
    assert.equal(asked.length, 0);
  });
});

describe('monthly statement', () => {
  /** An account whose server has `entries` per month and keeps created statements. */
  function account(entries) {
    const made = [];
    const state = { online: true, asked: 0, errors: 0 };
    const need = () => {
      state.asked += 1;
      if (!state.online) throw new Error('No connection');
    };
    return {
      made,
      state,
      deps: {
        keyOf: (ctx) => ctx.name,
        exists: async (ctx, start) => (need(), made.includes(`${ctx.name} ${start}`)),
        summarize: async (_ctx, range) => (need(), { transactionCount: entries[range.start] ?? 0, openingBalance: 0 }),
        create: async (ctx, range) => (need(), void made.push(`${ctx.name} ${range.start}`)),
        onError: () => (state.errors += 1),
      },
    };
  }
  const ME = [{ name: 'personal' }];

  test('is created on the 1st by an app that was already open in December', async () => {
    const { made, deps } = account({ '2026-12-01': 34 });
    const checked = new Set();
    await createMissingStatements(ME, checked, deps, NEW_YEARS_EVE);
    assert.deepEqual(made, []); // November had no entries
    await createMissingStatements(ME, checked, deps, NEW_YEARS_DAY);
    assert.deepEqual(made, ['personal 2026-12-01']);
  });

  test('is created once, however often the app is reopened', async () => {
    const { made, state, deps } = account({ '2026-12-01': 34 });
    const checked = new Set();
    await createMissingStatements(ME, checked, deps, NEW_YEARS_DAY);
    const asked = state.asked;
    await createMissingStatements(ME, checked, deps, NEW_YEARS_DAY);
    assert.deepEqual(made, ['personal 2026-12-01']);
    assert.equal(state.asked, asked);
  });

  test('that failed without a connection is created next time', async () => {
    const { made, state, deps } = account({ '2026-12-01': 34 });
    const checked = new Set();
    state.online = false;
    await createMissingStatements(ME, checked, deps, NEW_YEARS_DAY);
    assert.deepEqual(made, []);
    assert.equal(state.errors, 1);
    state.online = true;
    await createMissingStatements(ME, checked, deps, NEW_YEARS_DAY);
    assert.deepEqual(made, ['personal 2026-12-01']);
  });

  test('is made for the household as well', async () => {
    const { made, deps } = account({ '2026-12-01': 3 });
    await createMissingStatements([...ME, { name: 'family' }], new Set(), deps, NEW_YEARS_DAY);
    assert.deepEqual(made, ['personal 2026-12-01', 'family 2026-12-01']);
  });
});

describe('Analytics month', () => {
  const december = { start: '2026-12-01', end: '2026-12-31' };
  const january = { start: '2027-01-01', end: '2027-01-31' };

  test('moves on with the calendar while showing the current month', () => {
    // null: "whatever month it is now".
    assert.equal(followMonth(december, NEW_YEARS_EVE), null);
    assert.equal(followMonth(january, NEW_YEARS_DAY), null);
  });

  test('stays put when an older month was picked', () => {
    assert.deepEqual(followMonth(december, NEW_YEARS_DAY), december);
  });
});
