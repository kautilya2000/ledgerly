import { useEffect, useState } from 'react';

import { convertAmount } from '@/domain/currency';
import { getRate } from '@/services/fx';
import { formatMoney } from '@/utils/currency';

/**
 * Live "≈ €45.12" preview of what a shared entry will count as in the
 * household's currency. Returns null when no conversion is needed or the rate
 * isn't available yet.
 */
export function useFxPreview({
  from,
  to,
  date,
  amount,
}: {
  from: string;
  to: string | null;
  date: string;
  amount: number | null;
}): string | null {
  const [rate, setRate] = useState<number | null>(null);

  useEffect(() => {
    setRate(null);
    if (!to || to === from) return;
    let cancelled = false;
    // Debounce while the user is still picking a date.
    const timer = setTimeout(() => {
      getRate(from, to, date)
        .then((fx) => !cancelled && setRate(fx.rate))
        .catch(() => undefined);
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [from, to, date]);

  if (!to || to === from || rate === null || !amount) return null;
  return `≈ ${formatMoney(convertAmount(amount, rate), { currency: to })}`;
}
