import type { PeriodSummary } from '@/types/domain';

/** The totals a saved statement stores (monthly_reports columns). */
export interface StoredStatementTotals {
  opening_balance: number;
  total_credit: number;
  total_debit: number;
  closing_balance: number;
  transaction_count: number;
}

const cents = (n: number) => Math.round(Number(n) * 100);

/** True when a saved statement still matches what the ledger says for its period. */
export function statementMatchesLedger(stored: StoredStatementTotals, live: PeriodSummary): boolean {
  return (
    cents(stored.opening_balance) === cents(live.openingBalance) &&
    cents(stored.total_credit) === cents(live.totalCredit) &&
    cents(stored.total_debit) === cents(live.totalDebit) &&
    cents(stored.closing_balance) === cents(live.closingBalance) &&
    Number(stored.transaction_count) === live.transactionCount
  );
}

/** The stored columns for a live summary. */
export function totalsFromSummary(live: PeriodSummary): StoredStatementTotals {
  return {
    opening_balance: live.openingBalance,
    total_credit: live.totalCredit,
    total_debit: live.totalDebit,
    closing_balance: live.closingBalance,
    transaction_count: live.transactionCount,
  };
}
