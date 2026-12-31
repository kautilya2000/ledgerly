import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

/** Run `callback` each time the app comes back to the front (not when it first opens). */
export function useOnForeground(callback: () => void) {
  const latest = useRef(callback);
  latest.current = callback;
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') latest.current();
    });
    return () => sub.remove();
  }, []);
}
