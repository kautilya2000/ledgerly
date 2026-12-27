import { useRef, type ReactElement, type ReactNode } from 'react';
import {
  Animated,
  View,
  type RefreshControlProps,
  type ScrollViewInstance,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets, type Edge } from 'react-native-safe-area-context';

import { layout, spacing, useTheme } from '@/theme';

import { useFastScroll } from './FastScroller';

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
  /** A scroll bar that can be dragged, shown on long pages (default on). */
  fastScroll?: boolean;
}

export function Screen({
  children,
  scroll = true,
  edges = ['top'],
  padded = true,
  contentStyle,
  bottomInset,
  refreshControl,
  fastScroll = true,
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
  const scrollRef = useRef<ScrollViewInstance>(null);
  const fast = useFastScroll((y) => scrollRef.current?.scrollTo({ y, animated: false }), {
    top: insets.top + spacing.sm,
    bottom: bottomInset ?? insets.bottom,
  });

  if (!scroll) {
    return (
      <View style={[{ flex: 1, backgroundColor: colors.background }, padding]}>
        <View style={[{ flex: 1 }, inner, contentStyle]}>{children}</View>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }} {...fast.containerProps}>
      <Animated.ScrollView
        ref={scrollRef}
        style={{ flex: 1 }}
        contentContainerStyle={padding}
        keyboardShouldPersistTaps="handled"
        refreshControl={refreshControl}
        contentInsetAdjustmentBehavior="never"
        {...(fastScroll ? fast.scrollProps : null)}
      >
        <View style={[inner, contentStyle]}>{children}</View>
      </Animated.ScrollView>
      {fastScroll ? fast.scroller : null}
    </View>
  );
}
