import { supabase } from '@/lib/supabase';
import type { MonthlyReport } from '@/types/domain';

import { toAppError } from './errors';
import type { LedgerScope } from './transactions';

/** Statement archive for a scope, newest period first. */
export async function listReports(scope: LedgerScope): Promise<MonthlyReport[]> {
  let query = supabase.from('monthly_reports').select('*');
  query =
    scope.kind === 'personal'
      ? query.eq('scope', 'personal').eq('user_id', scope.userId)
      : query.eq('scope', 'household').eq('household_id', scope.householdId);
  const { data, error } = await query.order('period_start', { ascending: false }).order('generated_at', { ascending: false });
  if (error) throw toAppError(error);
  return (data ?? []).map((r) => ({
    ...r,
    opening_balance: Number(r.opening_balance),
    total_credit: Number(r.total_credit),
    total_debit: Number(r.total_debit),
    closing_balance: Number(r.closing_balance),
  }));
}
