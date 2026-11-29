import type { ReactElement, ReactNode } from 'react';
import { ScrollView, View, type RefreshControlProps, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets, type Edge } from 'react-native-safe-area-context';

import { layout, spacing, useTheme } from '@/theme';

export interface ScreenProps {
  children: ReactNode;
  scroll?: boolean;
  /** Safe-area edges to pad. Tab screens usually omit 'bottom' (the tab bar handles it). */
  edges?: Edge[];
  padded?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
  /** Extra bottom padding (e.g. useTabBarInset() on tab screens). */
  bottomInset?: number;
  refreshControl?: ReactElement<RefreshControlProps>;
}

export function Screen({
  children,
  scroll = true,
  edges = ['top'],
  padded = true,
  contentStyle,
  bottomInset,
  refreshControl,
}: ScreenProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const padding: ViewStyle = {
    paddingTop: edges.includes('top') ? insets.top + spacing.sm : 0,
    paddingBottom: bottomInset ?? (edges.includes('bottom') ? insets.bottom + spacing.lg : spacing.huge),
    paddingLeft: (edges.includes('left') ? insets.left : 0) + (padded ? layout.screenPaddingX : 0),
    paddingRight: (edges.includes('right') ? insets.right : 0) + (padded ? layout.screenPaddingX : 0),
  };
  const inner: ViewStyle = { width: '100%', maxWidth: layout.maxContentWidth, alignSelf: 'center' };

  if (!scroll) {
    return (
      <View style={[{ flex: 1, backgroundColor: colors.background }, padding]}>
        <View style={[{ flex: 1 }, inner, contentStyle]}>{children}</View>
      </View>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={padding}
      keyboardShouldPersistTaps="handled"
      refreshControl={refreshControl}
      contentInsetAdjustmentBehavior="never"
    >
      <View style={[inner, contentStyle]}>{children}</View>
    </ScrollView>
  );
}
