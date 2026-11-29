import { CheckCircle2, AlertCircle } from 'lucide-react-native';
import { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useToastStore } from '@/stores/toastStore';
import { elevation, layout, radii, spacing, useTheme, zIndex } from '@/theme';

import { Text } from './Text';

/** Renders the current toast above the tab bar. Mount once in the signed-in layout. */
export function ToastHost({ bottomOffset = layout.tabBarHeight + spacing.lg }: { bottomOffset?: number }) {
  const theme = useTheme();
  const { colors } = theme;
  const insets = useSafeAreaInsets();
  const current = useToastStore((s) => s.current);
  const dismiss = useToastStore((s) => s.dismiss);

  useEffect(() => {
    if (!current) return;
    const t = setTimeout(() => dismiss(current.id), current.durationMs);
    return () => clearTimeout(t);
  }, [current, dismiss]);

  if (!current) return null;
  const Icon = current.tone === 'error' ? AlertCircle : current.tone === 'success' ? CheckCircle2 : null;
  const iconColor = current.tone === 'error' ? colors.danger : colors.success;

  return (
    <View
      pointerEvents="box-none"
      style={{ position: 'absolute', left: 0, right: 0, bottom: insets.bottom + bottomOffset, alignItems: 'center', zIndex: zIndex.toast }}
    >
      <Animated.View
        key={current.id}
        entering={FadeInDown.springify().damping(18)}
        exiting={FadeOutDown.duration(160)}
        accessibilityLiveRegion="polite"
        accessibilityRole="alert"
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.md,
          maxWidth: layout.maxContentWidth - spacing.xxxl,
          marginHorizontal: spacing.lg,
          paddingVertical: spacing.md,
          paddingLeft: spacing.lg,
          paddingRight: current.action ? spacing.sm : spacing.lg,
          borderRadius: radii.lg,
          backgroundColor: theme.isDark ? colors.surfacePressed : colors.textPrimary,
          ...elevation(3, theme.isDark, colors.shadow),
        }}
      >
        {Icon ? <Icon size={18} color={iconColor} /> : null}
        <Text variant="subhead" style={{ flexShrink: 1, color: theme.isDark ? colors.textPrimary : colors.textInverse }}>
          {current.message}
        </Text>
        {current.action ? (
          <Pressable
            onPress={() => {
              current.action?.onPress();
              dismiss(current.id);
            }}
            hitSlop={layout.hitSlop}
            accessibilityRole="button"
            style={{ paddingHorizontal: spacing.md, paddingVertical: spacing.xs }}
          >
            <Text variant="subhead" style={{ color: theme.isDark ? colors.accent : colors.accentMuted, fontWeight: '700' }}>
              {current.action.label}
            </Text>
          </Pressable>
        ) : null}
      </Animated.View>
    </View>
  );
}
