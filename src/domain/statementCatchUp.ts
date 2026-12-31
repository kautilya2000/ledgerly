import type { DateRange } from '@/types/domain';
import { previousMonthRange } from '@/utils/date';

export interface CatchUpDeps<C> {
  /** Identifies whose statement it is (personal or a household). */
  keyOf: (ctx: C) => string;
  exists: (ctx: C, periodStart: string) => Promise<boolean>;
  summarize: (ctx: C, range: DateRange) => Promise<{ transactionCount: number; openingBalance: number }>;
  create: (ctx: C, range: DateRange) => Promise<void>;
  onError: (error: unknown) => void;
}

/**
 * Create last month's statement for each context that doesn't have one yet.
 * Safe to call every time the app comes to the front: `checked` remembers what
 * is settled for which month, so a repeat costs nothing, while a failure (say,
 * no connection yet) is tried again on the next call.
 */
export async function createMissingStatements<C>(
  contexts: C[],
  checked: Set<string>,
  deps: CatchUpDeps<C>,
  now: Date = new Date(),
): Promise<void> {
  const range = previousMonthRange(now);
  for (const ctx of contexts) {
    const key = `${deps.keyOf(ctx)}:${range.start}`;
    if (checked.has(key)) continue;
    checked.add(key);
    try {
      if (await deps.exists(ctx, range.start)) continue;
      const summary = await deps.summarize(ctx, range);
      // Nothing happened and nothing carried over: no statement to send.
      if (summary.transactionCount === 0 && summary.openingBalance === 0) continue;
      await deps.create(ctx, range);
    } catch (error) {
      checked.delete(key);
      deps.onError(error);
    }
  }
}
