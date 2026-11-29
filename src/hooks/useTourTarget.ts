import { useCallback, useEffect, useRef, type ComponentRef } from 'react';
import type { View } from 'react-native';

import { useTourStore } from '@/stores/tourStore';

/**
 * Register a view as a guided-tour spotlight target:
 *   const tour = useTourTarget('balance');
 *   <View ref={tour.ref} onLayout={tour.onLayout} collapsable={false}>…</View>
 * Positions are measured in window coordinates, so the overlay can sit above
 * every screen and the tab bar.
 */
export function useTourTarget(id: string) {
  const ref = useRef<ComponentRef<typeof View>>(null);
  const measureTick = useTourStore((s) => s.measureTick);
  const running = useTourStore((s) => s.running);

  const measure = useCallback(() => {
    // Wait a frame so layout (and any scroll) has settled.
    requestAnimationFrame(() => {
      ref.current?.measureInWindow((x, y, width, height) => {
        if (width > 0 && height > 0) useTourStore.getState().setTarget(id, { x, y, width, height });
      });
    });
  }, [id]);

  useEffect(() => {
    if (running) measure();
  }, [running, measureTick, measure]);

  useEffect(() => () => useTourStore.getState().setTarget(id, null), [id]);

  return { ref, onLayout: measure, collapsable: false as const };
}
