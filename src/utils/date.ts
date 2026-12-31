import {
  addMonths,
  endOfMonth,
  format,
  isSameMonth,
  isToday,
  isYesterday,
  parseISO,
  startOfMonth,
  subMonths,
} from 'date-fns';

import type { DateRange } from '@/types/domain';

/** Local calendar date as YYYY-MM-DD (never via toISOString, which shifts to UTC). */
export function toDateString(date: Date): string {
  return format(date, 'yyyy-MM-dd');
}

/** Parse a YYYY-MM-DD string as a local date. */
export function fromDateString(value: string): Date {
  return parseISO(value);
}

export function today(): string {
  return toDateString(new Date());
}

export function monthRange(anyDayInMonth: Date): DateRange {
  return { start: toDateString(startOfMonth(anyDayInMonth)), end: toDateString(endOfMonth(anyDayInMonth)) };
}

export function currentMonthRange(now: Date = new Date()): DateRange {
  return monthRange(now);
}

/** The month a 1st-of-month statement covers: the one before `now`. */
export function previousMonthRange(now: Date = new Date()): DateRange {
  return monthRange(subMonths(now, 1));
}

export function shiftMonth(range: DateRange, delta: number): DateRange {
  return monthRange(addMonths(fromDateString(range.start), delta));
}

/**
 * What a month picker should remember: null for the current month, so it moves
 * on by itself when the calendar does, or the older month that was picked.
 */
export function followMonth(range: DateRange, now: Date = new Date()): DateRange | null {
  return range.start === currentMonthRange(now).start ? null : range;
}

/** "November 2026" */
export function formatMonthYear(value: string | Date): string {
  return format(typeof value === 'string' ? fromDateString(value) : value, 'MMMM yyyy');
}

/** "November 1 – November 30, 2026" (statement period header). */
export function formatStatementPeriod({ start, end }: DateRange): string {
  const s = fromDateString(start);
  const e = fromDateString(end);
  if (s.getFullYear() === e.getFullYear()) {
    return `${format(s, 'MMMM d')} – ${format(e, 'MMMM d, yyyy')}`;
  }
  return `${format(s, 'MMMM d, yyyy')} – ${format(e, 'MMMM d, yyyy')}`;
}

/** Row label in transaction lists: "Today", "Yesterday", "Nov 24". */
export function formatRelativeDay(value: string, now: Date = new Date()): string {
  const d = fromDateString(value);
  if (isToday(d)) return 'Today';
  if (isYesterday(d)) return 'Yesterday';
  return format(d, d.getFullYear() === now.getFullYear() ? 'MMM d' : 'MMM d, yyyy');
}

/** "Nov 24, 2026" */
export function formatShortDate(value: string): string {
  return format(fromDateString(value), 'MMM d, yyyy');
}

export function isInCurrentMonth(value: string, now: Date = new Date()): boolean {
  return isSameMonth(fromDateString(value), now);
}

/** Period key for report de-duplication: "2026-11". */
export function periodKey(range: DateRange): string {
  return range.start.slice(0, 7);
}
