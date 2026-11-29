import { create } from 'zustand';

export interface Toast {
  id: number;
  message: string;
  tone: 'default' | 'success' | 'error';
  action?: { label: string; onPress: () => void };
  durationMs: number;
}

interface ToastState {
  current: Toast | null;
  show: (toast: Omit<Toast, 'id' | 'durationMs' | 'tone'> & Partial<Pick<Toast, 'durationMs' | 'tone'>>) => void;
  dismiss: (id?: number) => void;
}

let nextId = 1;

/** One toast at a time; a new one replaces the old (like iOS/Android snackbars). */
export const useToastStore = create<ToastState>((set, get) => ({
  current: null,
  show: ({ durationMs, tone, ...rest }) =>
    set({
      current: {
        id: nextId++,
        tone: tone ?? 'default',
        durationMs: durationMs ?? (rest.action ? 5000 : 2600),
        ...rest,
      },
    }),
  dismiss: (id) => {
    if (id === undefined || get().current?.id === id) set({ current: null });
  },
}));

export const toast = {
  show: (...args: Parameters<ToastState['show']>) => useToastStore.getState().show(...args),
  success: (message: string) => useToastStore.getState().show({ message, tone: 'success' }),
  error: (message: string) => useToastStore.getState().show({ message, tone: 'error' }),
};
