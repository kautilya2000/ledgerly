import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * What the home-screen widget shows. Saved by the app whenever the dashboard
 * loads, and read by the widget's headless task when Android asks it to
 * redraw (the widget can't query Supabase itself).
 */
export interface WidgetSnapshot {
  /** "November" */
  monthLabel: string;
  /** Pre-formatted in the user's locale, e.g. "$1,234.56" / "1.234,56 €". */
  spent: string;
  income: string;
  /** "Personal" or the household name. */
  scopeLabel: string;
  signedIn: boolean;
  updatedAt: number;
}

const KEY = 'ledgerly.widget-snapshot';

export const EMPTY_SNAPSHOT: WidgetSnapshot = {
  monthLabel: '',
  spent: '—',
  income: '—',
  scopeLabel: 'Ledgerly',
  signedIn: false,
  updatedAt: 0,
};

export async function loadWidgetSnapshot(): Promise<WidgetSnapshot> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? { ...EMPTY_SNAPSHOT, ...(JSON.parse(raw) as Partial<WidgetSnapshot>) } : EMPTY_SNAPSHOT;
  } catch {
    return EMPTY_SNAPSHOT;
  }
}

export async function saveWidgetSnapshot(snapshot: WidgetSnapshot): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(snapshot)).catch(() => undefined);
}

/** Deep links the widget buttons open (handled by app/(app)/shortcut.tsx). */
export const WIDGET_LINKS = {
  jarvis: 'ledgerly://shortcut?feature=jarvis',
  expense: 'ledgerly://shortcut?feature=add_expense',
  income: 'ledgerly://shortcut?feature=add_income',
} as const;

export const WIDGET_NAME = 'VoiceLog';
