import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  PanResponder,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';

import { useTheme } from '@/theme';

/** The bar shows once the content is this many screens tall. */
const MIN_PAGES = 1.6;
const MIN_THUMB = 48;
const TOUCH_WIDTH = 32;
const IDLE_OPACITY = 0.45;
const REST_DELAY_MS = 1200;

export interface FastScroll {
  /** Spread onto the scroll view (ScrollView, SectionList, FlatList; use the Animated.* version). */
  scrollProps: {
    onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
    scrollEventThrottle: number;
    onContentSizeChange: (width: number, height: number) => void;
    onScrollBeginDrag: () => void;
    onScrollEndDrag: () => void;
    onMomentumScrollEnd: () => void;
    showsVerticalScrollIndicator: false;
  };
  /**
   * Spread onto the parent, which must be the same size as the scroll view. The
   * scroll view's own onLayout can't be used: a list also calls it with the size
   * of its "empty" element, so a loading spinner would pass for the page.
   */
  containerProps: { onLayout: (event: LayoutChangeEvent) => void };
  /** Render next to the scroll view, inside that parent. */
  scroller: React.ReactElement | null;
}

/**
 * A scroll bar you can grab: drag the thumb on the right edge to move through
 * a long page quickly (Android's own scroll bar can't be dragged). It sits in
 * the page margin, dims when idle, and hides when the page is short.
 */
export function useFastScroll(
  scrollTo: (y: number) => void,
  insets: { top?: number; bottom?: number } = {},
): FastScroll {
  const { colors } = useTheme();
  const scrollY = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(IDLE_OPACITY)).current;
  const offset = useRef(0);
  const restTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [contentHeight, setContentHeight] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(0);
  const [dragging, setDragging] = useState(false);

  const top = insets.top ?? 0;
  const bottom = insets.bottom ?? 0;
  const track = Math.max(0, viewportHeight - top - bottom);
  const maxScroll = Math.max(0, contentHeight - viewportHeight);
  const visible = viewportHeight > 0 && contentHeight >= viewportHeight * MIN_PAGES && track > MIN_THUMB * 2;
  const thumb = visible ? Math.min(track / 2, Math.max(MIN_THUMB, (track * viewportHeight) / contentHeight)) : 0;

  // The pan handler is made once; it reads the latest sizes from here.
  const geometry = useRef({ track, thumb, maxScroll });
  geometry.current = { track, thumb, maxScroll };
  const scrollToRef = useRef(scrollTo);
  scrollToRef.current = scrollTo;

  const wake = useCallback(() => {
    if (restTimer.current) clearTimeout(restTimer.current);
    restTimer.current = null;
    Animated.timing(opacity, { toValue: 1, duration: 120, useNativeDriver: true }).start();
  }, [opacity]);

  const rest = useCallback(() => {
    if (restTimer.current) clearTimeout(restTimer.current);
    restTimer.current = setTimeout(() => {
      restTimer.current = null;
      Animated.timing(opacity, { toValue: IDLE_OPACITY, duration: 300, useNativeDriver: true }).start();
    }, REST_DELAY_MS);
  }, [opacity]);

  useEffect(
    () => () => {
      if (restTimer.current) clearTimeout(restTimer.current);
    },
    [],
  );

  const onScroll = useMemo(
    () =>
      Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], {
        useNativeDriver: true,
        listener: (event: NativeSyntheticEvent<NativeScrollEvent>) => {
          offset.current = event.nativeEvent.contentOffset.y;
        },
      }) as (event: NativeSyntheticEvent<NativeScrollEvent>) => void,
    [scrollY],
  );

  const pan = useMemo(() => {
    let startOffset = 0;
    // Page pixels per finger pixel, fixed for the whole drag so the page doesn't jump when older entries load.
    let ratio = 0;
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        const { track: t, thumb: h, maxScroll: max } = geometry.current;
        startOffset = offset.current;
        ratio = t > h ? max / (t - h) : 0;
        setDragging(true);
        wake();
        Haptics.selectionAsync().catch(() => undefined);
      },
      onPanResponderMove: (_, gesture) => {
        const y = Math.min(geometry.current.maxScroll, Math.max(0, startOffset + gesture.dy * ratio));
        scrollToRef.current(y);
      },
      onPanResponderRelease: () => {
        setDragging(false);
        rest();
      },
      onPanResponderTerminate: () => {
        setDragging(false);
        rest();
      },
    });
  }, [rest, wake]);

  const translateY = useMemo(
    () =>
      maxScroll > 0
        ? scrollY.interpolate({ inputRange: [0, maxScroll], outputRange: [0, track - thumb], extrapolate: 'clamp' })
        : 0,
    [maxScroll, scrollY, thumb, track],
  );

  const scroller = visible ? (
    <Animated.View
      {...pan.panHandlers}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      hitSlop={{ top: 12, bottom: 12, left: 8 }}
      style={{
        position: 'absolute',
        right: 0,
        top,
        width: TOUCH_WIDTH,
        height: thumb,
        alignItems: 'flex-end',
        paddingRight: 3,
        opacity,
        transform: [{ translateY }],
      }}
    >
      <Animated.View
        style={{
          flex: 1,
          width: dragging ? 7 : 5,
          borderRadius: 4,
          backgroundColor: dragging ? colors.accent : colors.textSecondary,
        }}
      />
    </Animated.View>
  ) : null;

  return {
    scrollProps: {
      onScroll,
      scrollEventThrottle: 16,
      onContentSizeChange: (_w, h) => setContentHeight(h),
      onScrollBeginDrag: wake,
      onScrollEndDrag: rest,
      onMomentumScrollEnd: rest,
      showsVerticalScrollIndicator: false,
    },
    containerProps: { onLayout: (e) => setViewportHeight(e.nativeEvent.layout.height) },
    scroller,
  };
}
