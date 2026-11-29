import { Eye, EyeOff } from 'lucide-react-native';
import { useState, type ComponentRef, type ReactNode, type Ref } from 'react';
import { Pressable, TextInput, View, type TextInputProps } from 'react-native';

import { layout, radii, spacing, typography, useTheme } from '@/theme';

import { Text } from './Text';

/** Instance type for refs to a TextField (focus(), blur()). */
export type TextInputHandle = ComponentRef<typeof TextInput>;

export interface TextFieldProps extends Omit<TextInputProps, 'style'> {
  label: string;
  error?: string | null;
  hint?: string;
  /** Shows a show/hide toggle and hides the text by default. */
  password?: boolean;
  leading?: ReactNode;
  /** Element after the input, e.g. a clear button. */
  trailing?: ReactNode;
  ref?: Ref<TextInputHandle>;
}

export function TextField({
  label,
  error,
  hint,
  password = false,
  leading,
  trailing,
  onFocus,
  onBlur,
  editable = true,
  ref,
  ...rest
}: TextFieldProps) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(password);

  const borderColor = error ? colors.danger : focused ? colors.inputBorderFocused : colors.inputBorder;

  return (
    <View style={{ gap: spacing.xs }}>
      <Text variant="subhead" color="textSecondary" nativeID={`${label}-label`}>
        {label}
      </Text>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          minHeight: 52,
          borderRadius: radii.md,
          borderWidth: focused || error ? 1.5 : 1,
          borderColor,
          backgroundColor: colors.inputBackground,
          paddingHorizontal: spacing.lg,
          gap: spacing.sm,
          opacity: editable ? 1 : 0.6,
        }}
      >
        {leading}
        <TextInput
          ref={ref}
          {...rest}
          editable={editable}
          accessibilityLabel={label}
          accessibilityLabelledBy={`${label}-label`}
          secureTextEntry={hidden}
          placeholderTextColor={colors.placeholder}
          selectionColor={colors.accent}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[typography.body, { flex: 1, color: colors.textPrimary, paddingVertical: spacing.md }]}
        />
        {trailing}
        {password && (
          <Pressable
            onPress={() => setHidden((h) => !h)}
            hitSlop={layout.hitSlop}
            accessibilityRole="button"
            accessibilityLabel={hidden ? 'Show password' : 'Hide password'}
          >
            {hidden ? <Eye size={20} color={colors.textTertiary} /> : <EyeOff size={20} color={colors.textTertiary} />}
          </Pressable>
        )}
      </View>
      {error ? (
        <Text variant="caption" color="danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : hint ? (
        <Text variant="caption" color="textTertiary">
          {hint}
        </Text>
      ) : null}
    </View>
  );
}
