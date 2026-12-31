import type { DateRange } from '@/types/domain';
import { currentMonthRange, fromDateString, monthRange } from '@/utils/date';

export interface MonthHistoryRow {
  /** "2026-12": what the history screen is opened with. */
  key: string;
  start: string;
  credit: number;
  debit: number;
  /** Still in progress, so the totals can change. */
  isCurrent: boolean;
}

/** The months that have entries, newest first, from the server's month-by-month totals. */
export function monthsWithEntries(
  trend: { month: string; credit: number; debit: number }[],
  now: Date = new Date(),
): MonthHistoryRow[] {
  const current = currentMonthRange(now).start;
  return trend
    .filter((m) => m.credit !== 0 || m.debit !== 0)
    .map((m) => ({
      key: m.month.slice(0, 7),
      start: m.month,
      credit: m.credit,
      debit: m.debit,
      isCurrent: m.month === current,
    }))
    .sort((a, b) => b.start.localeCompare(a.start));
}

/** The month a history link asks for ("2026-12"), or null when it isn't one. */
export function monthFromParam(value: string | string[] | undefined): DateRange | null {
  if (typeof value !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) return null;
  return monthRange(fromDateString(`${value}-01`));
}
