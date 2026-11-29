import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { BottomTabBarHeightCallbackContext, type BottomTabBarProps } from 'expo-router/tabs';
import { ChartPie, FileText, House, UserRound, type LucideIcon } from 'lucide-react-native';
import { useContext } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/ui';
import { useTourTarget } from '@/hooks/useTourTarget';
import { layout, spacing, useTheme, zIndex } from '@/theme';

import { JarvisOrb } from './JarvisOrb';

const ICONS: Record<string, LucideIcon> = {
  index: House,
  analytics: ChartPie,
  reports: FileText,
  profile: UserRound,
};

/** A tab button that can be spotlighted by the guided tour. */
function TourAnchor({ id, children, style }: { id: string; children: React.ReactNode; style?: object }) {
  const target = useTourTarget(id);
  return (
    <View ref={target.ref} onLayout={target.onLayout} collapsable={false} style={style}>
      {children}
    </View>
  );
}

export interface GlassTabBarProps extends BottomTabBarProps {
  onOrbPress: () => void;
  onOrbLongPress: () => void;
  orbListening?: boolean;
}

/**
 * Floating frosted tab bar: Home · Analytics · [Jarvis orb] · Reports · Profile.
 * Positioned absolutely so content scrolls underneath; screens pad with
 * useTabBarInset().
 */
export function GlassTabBar({ state, descriptors, emitter, navigateToTab, onOrbPress, onOrbLongPress, orbListening }: GlassTabBarProps) {
  const theme = useTheme();
  const { colors } = theme;
  const insets = useSafeAreaInsets();
  const reportHeight = useContext(BottomTabBarHeightCallbackContext);
  const half = Math.ceil(state.routes.length / 2);

  const renderTab = (index: number) => {
    const route = state.routes[index]!;
    const { options } = descriptors[route.key]!;
    const focused = state.index === index;
    const Icon = ICONS[route.name] ?? House;
    const label = typeof options.title === 'string' ? options.title : route.name;
    const color = focused ? colors.tabIconActive : colors.tabIconInactive;

    return (
      <TourAnchor key={route.key} id={`tab-${route.name}`} style={{ flex: 1 }}>
      <Pressable
        accessibilityRole="tab"
        accessibilityState={{ selected: focused }}
        accessibilityLabel={label}
        onPress={() => {
          const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!focused && !event.defaultPrevented) {
            Haptics.selectionAsync().catch(() => undefined);
            navigateToTab(route.key);
          }
        }}
        onLongPress={() => emitter.emit({ type: 'tabLongPress', target: route.key })}
        style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3, minHeight: layout.minTouchTarget }}
      >
        <Icon size={22} color={color} strokeWidth={focused ? 2.4 : 2} />
        <Text variant="caption" style={{ fontSize: 11, lineHeight: 13, color, fontWeight: focused ? '600' : '500' }}>
          {label}
        </Text>
      </Pressable>
      </TourAnchor>
    );
  };

  return (
    <View
      onLayout={(e) => reportHeight?.(e.nativeEvent.layout.height)}
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: zIndex.tabBar,
        paddingBottom: Math.max(insets.bottom, spacing.sm),
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: colors.tabBarBorder,
      }}
    >
      {Platform.OS === 'ios' ? (
        <BlurView intensity={60} tint={theme.blurTint} style={StyleSheet.absoluteFill} />
      ) : null}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: Platform.OS === 'ios' ? colors.tabBar : colors.backgroundElevated }]} />
      <View style={{ flexDirection: 'row', alignItems: 'center', height: layout.tabBarHeight, paddingHorizontal: spacing.sm }}>
        {state.routes.slice(0, half).map((_, i) => renderTab(i))}
        <View style={{ width: layout.fabSize + spacing.md, alignItems: 'center' }}>
          <TourAnchor id="orb" style={{ marginTop: -layout.fabSize * 0.55 }}>
            <JarvisOrb onPress={onOrbPress} onLongPress={onOrbLongPress} listening={orbListening} />
          </TourAnchor>
        </View>
        {state.routes.slice(half).map((_, i) => renderTab(half + i))}
      </View>
    </View>
  );
}
