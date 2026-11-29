import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/ui';
import { layout, radii, spacing, useTheme } from '@/theme';

/** Gradient ring logo (matches the app icon). */
export function BrandMark({ size = 56 }: { size?: number }) {
  const { colors } = useTheme();
  const ring = Math.round(size * 0.18);
  return (
    <LinearGradient
      colors={[colors.accent, colors.credit]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center' }}
    >
      <View
        style={{
          width: size - ring * 2,
          height: size - ring * 2,
          borderRadius: (size - ring * 2) / 2,
          backgroundColor: colors.background,
        }}
      />
    </LinearGradient>
  );
}

export interface AuthScaffoldProps {
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
  showBack?: boolean;
}

export function AuthScaffold({ title, subtitle, children, footer, showBack = false }: AuthScaffoldProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {/* Soft brand glow behind the header */}
      <LinearGradient
        colors={[colors.accentMuted, 'transparent']}
        style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 320 }}
        pointerEvents="none"
      />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          flexGrow: 1,
          paddingTop: insets.top + spacing.lg,
          paddingBottom: insets.bottom + spacing.xxl,
          paddingHorizontal: layout.screenPaddingX,
        }}
      >
        <View style={{ width: '100%', maxWidth: 440, alignSelf: 'center', flex: 1 }}>
          <View style={{ height: 44, justifyContent: 'center' }}>
            {showBack && router.canGoBack() ? (
              <Pressable
                onPress={() => router.back()}
                accessibilityRole="button"
                accessibilityLabel="Go back"
                hitSlop={layout.hitSlop}
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: radii.pill,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: colors.surfaceMuted,
                }}
              >
                <ChevronLeft size={22} color={colors.textPrimary} />
              </Pressable>
            ) : null}
          </View>

          <View style={{ gap: spacing.lg, marginTop: spacing.lg, marginBottom: spacing.xxxl }}>
            <BrandMark />
            <View style={{ gap: spacing.sm }}>
              <Text variant="display" accessibilityRole="header">
                {title}
              </Text>
              {subtitle ? (
                <Text variant="body" color="textSecondary">
                  {subtitle}
                </Text>
              ) : null}
            </View>
          </View>

          <View style={{ gap: spacing.lg }}>{children}</View>

          {footer ? <View style={{ marginTop: 'auto', paddingTop: spacing.xxxl }}>{footer}</View> : null}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export function OrDivider() {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginVertical: spacing.xs }}>
      <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
      <Text variant="caption" color="textTertiary">
        or
      </Text>
      <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
    </View>
  );
}

/** "Don't have an account? Sign up" */
export function FooterLink({ prompt, action, onPress }: { prompt: string; action: string; onPress: () => void }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: spacing.xs }}>
      <Text variant="callout" color="textSecondary">
        {prompt}
      </Text>
      <Pressable onPress={onPress} accessibilityRole="link" hitSlop={layout.hitSlop}>
        <Text variant="callout" color="accent" style={{ fontWeight: '600' }}>
          {action}
        </Text>
      </Pressable>
    </View>
  );
}
