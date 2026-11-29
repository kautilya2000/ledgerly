import { useContext } from 'react';
import { BottomTabBarHeightContext } from 'expo-router/tabs';

import { spacing } from '@/theme';

/**
 * Bottom padding for scroll content on tab screens so the last row clears the
 * floating glass tab bar. Returns a safe default outside a tab navigator.
 */
export function useTabBarInset(): number {
  const height = useContext(BottomTabBarHeightContext);
  return (height ?? 0) + spacing.xxl;
}
