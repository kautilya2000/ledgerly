import { useCallback, useEffect, useRef, useState } from 'react';

import { AppError, toAppError } from '@/services/errors';

/**
 * Wraps an async handler with `loading` + user-facing `error` state, ignoring
 * double taps while running and updates after unmount.
 */
export function useAsyncAction<Args extends unknown[], R>(action: (...args: Args) => Promise<R>) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<AppError | null>(null);
  const running = useRef(false);
  const mounted = useRef(true);
  const actionRef = useRef(action);
  actionRef.current = action;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const run = useCallback(async (...args: Args): Promise<R | undefined> => {
    if (running.current) return undefined;
    running.current = true;
    setLoading(true);
    setError(null);
    try {
      return await actionRef.current(...args);
    } catch (e) {
      if (mounted.current) setError(toAppError(e));
      return undefined;
    } finally {
      running.current = false;
      if (mounted.current) setLoading(false);
    }
  }, []);

  const clearError = useCallback(() => setError(null), []);

  return { run, loading, error, setError, clearError };
}
