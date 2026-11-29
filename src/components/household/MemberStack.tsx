import { View } from 'react-native';

import { Avatar, Text } from '@/components/ui';
import { spacing, useTheme } from '@/theme';
import type { HouseholdMember } from '@/types/domain';

/** Overlapping avatars: "A B C +2". */
export function MemberStack({ members, max = 4, size = 28 }: { members: HouseholdMember[]; max?: number; size?: number }) {
  const { colors } = useTheme();
  const shown = members.slice(0, max);
  const extra = members.length - shown.length;

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      {shown.map((m, i) => (
        <View
          key={m.user_id}
          style={{
            marginLeft: i === 0 ? 0 : -size * 0.3,
            borderRadius: size,
            borderWidth: 2,
            borderColor: colors.surface,
          }}
        >
          <Avatar name={m.profile?.full_name || m.profile?.email || 'Member'} uri={m.profile?.avatar_url} size={size} />
        </View>
      ))}
      {extra > 0 ? (
        <Text variant="caption" color="textSecondary" style={{ marginLeft: spacing.sm }}>
          +{extra}
        </Text>
      ) : null}
    </View>
  );
}
