import { Image } from 'expo-image';
import { View } from 'react-native';

import { safeAvatarUri } from '@/domain/safeValues';
import { categoryHues, useTheme } from '@/theme';

import { Text } from './Text';

export interface AvatarProps {
  name: string;
  uri?: string | null;
  size?: number;
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const first = parts[0]![0] ?? '';
  const last = parts.length > 1 ? (parts[parts.length - 1]![0] ?? '') : '';
  return (first + last).toUpperCase();
}

/** Stable color per name so each family member keeps their color. */
function hueFor(name: string) {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) hash = (hash * 31 + name.charCodeAt(i)) | 0;
  const palette = categoryHues.filter((h) => h !== 'slate');
  return palette[Math.abs(hash) % palette.length]!;
}

export function Avatar({ name, uri: storedUri, size = 40 }: AvatarProps) {
  const uri = safeAvatarUri(storedUri);
  const { colors } = useTheme();
  const hue = colors.category[hueFor(name)];

  return (
    <View
      accessibilityRole="image"
      accessibilityLabel={name}
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        overflow: 'hidden',
        backgroundColor: hue.background,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {uri ? (
        <Image source={{ uri }} style={{ width: size, height: size }} contentFit="cover" transition={150} />
      ) : (
        <Text style={{ color: hue.foreground, fontSize: size * 0.38, fontWeight: '700' }}>{initials(name)}</Text>
      )}
    </View>
  );
}
