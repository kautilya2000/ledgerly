import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export interface TargetRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Bump when the tour content changes enough that everyone should see it again. */
export const TOUR_VERSION = 1;

interface TourState {
  /** Last tour version the user finished or skipped (persisted). */
  seenVersion: number;
  hydrated: boolean;
  running: boolean;
  stepIndex: number;
  targets: Record<string, TargetRect>;
  /** Incremented to ask every target to re-measure itself. */
  measureTick: number;

  requestStart: () => void;
  start: () => void;
  goTo: (index: number) => void;
  finish: () => void;
  setTarget: (id: string, rect: TargetRect | null) => void;
  remeasure: () => void;
}

export const useTourStore = create<TourState>()(
  persist(
    (set) => ({
      seenVersion: 0,
      hydrated: false,
      running: false,
      stepIndex: 0,
      targets: {},
      measureTick: 0,

      /** Show the tour on the next visit to Home (after onboarding, or "Replay tour"). */
      requestStart: () => set({ seenVersion: 0, running: false, stepIndex: 0 }),
      start: () => set((s) => ({ running: true, stepIndex: 0, measureTick: s.measureTick + 1 })),
      goTo: (stepIndex) => set((s) => ({ stepIndex, measureTick: s.measureTick + 1 })),
      finish: () => set({ running: false, stepIndex: 0, seenVersion: TOUR_VERSION }),
      setTarget: (id, rect) =>
        set((s) => {
          const next = { ...s.targets };
          if (rect) next[id] = rect;
          else delete next[id];
          return { targets: next };
        }),
      remeasure: () => set((s) => ({ measureTick: s.measureTick + 1 })),
    }),
    {
      name: 'ledgerly.tour',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ seenVersion }) => ({ seenVersion }),
      onRehydrateStorage: () => () => {
        useTourStore.setState({ hydrated: true });
      },
    },
  ),
);
