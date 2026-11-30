import { router } from 'expo-router';
import { Camera, ImageIcon, Mail, Trash2, User } from 'lucide-react-native';
import { useState } from 'react';
import { ActionSheetIOS, ActivityIndicator, Alert, Platform, Pressable, View } from 'react-native';

import { Avatar, Button, InlineMessage, Screen, Text, TextField } from '@/components/ui';
import { useAsyncAction } from '@/hooks/useAsyncAction';
import { pickAvatar, type AvatarSource } from '@/services/avatar';
import { AppError, toAppError } from '@/services/errors';
import { displayNameOf, useSessionStore } from '@/stores/sessionStore';
import { spacing, useTheme } from '@/theme';

/** Profile → Edit profile: photo and name. */
export default function EditProfileScreen() {
  const { colors } = useTheme();
  const profile = useSessionStore((s) => s.profile);
  const user = useSessionStore((s) => s.user);
  const updateProfile = useSessionStore((s) => s.updateProfile);
  const [fullName, setFullName] = useState(displayNameOf(profile, user));
  /** undefined = unchanged; null = remove the photo; string = new photo. */
  const [avatar, setAvatar] = useState<string | null | undefined>(undefined);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [processingPhoto, setProcessingPhoto] = useState(false);

  const shownAvatar = avatar === undefined ? (profile?.avatar_url ?? null) : avatar;
  const previewName = fullName.trim() || displayNameOf(profile, user);

  const choose = async (source: AvatarSource) => {
    setPhotoError(null);
    try {
      const uri = await pickAvatar(source, () => setProcessingPhoto(true));
      if (uri) setAvatar(uri);
    } catch (error) {
      setPhotoError(toAppError(error).message);
    } finally {
      setProcessingPhoto(false);
    }
  };

  const openPhotoMenu = () => {
    const hasPhoto = !!shownAvatar;
    const options: { label: string; run: () => void; destructive?: boolean }[] = [
      { label: 'Choose from library', run: () => void choose('library') },
      { label: 'Take photo', run: () => void choose('camera') },
      ...(hasPhoto
        ? [
            {
              label: 'Remove photo',
              run: () => setAvatar(null),
              destructive: true,
            },
          ]
        : []),
    ];
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          options: [...options.map((o) => o.label), 'Cancel'],
          cancelButtonIndex: options.length,
          destructiveButtonIndex: hasPhoto ? options.length - 1 : undefined,
        },
        (i) => options[i]?.run(),
      );
    } else {
      Alert.alert('Profile photo', undefined, [
        ...options.map((o) => ({
          text: o.label,
          onPress: o.run,
          style: o.destructive ? ('destructive' as const) : ('default' as const),
        })),
        { text: 'Cancel', style: 'cancel' as const },
      ]);
    }
  };

  const save = useAsyncAction(async () => {
    const trimmed = fullName.trim();
    if (!trimmed) throw new AppError('validation', 'Enter your name.');
    console.log('[avatar] saving profile', {
      photoChanged: avatar !== undefined,
      bytes: typeof avatar === 'string' ? avatar.length : 0,
    });
    await updateProfile({
      full_name: trimmed,
      ...(avatar !== undefined ? { avatar_url: avatar } : null),
    });
    console.log('[avatar] saved');
    router.back();
  });

  return (
    <Screen edges={['bottom']}>
      <View style={{ gap: spacing.xl, paddingTop: spacing.xl }}>
        {save.error ? <InlineMessage tone="error" message={save.error.message} /> : null}

        <View style={{ alignItems: 'center', gap: spacing.md }}>
          <Pressable
            onPress={openPhotoMenu}
            accessibilityRole="button"
            accessibilityLabel={shownAvatar ? 'Change profile photo' : 'Add profile photo'}
          >
            <Avatar name={previewName} uri={shownAvatar} size={112} />
            <View
              style={{
                position: 'absolute',
                right: 0,
                bottom: 0,
                width: 36,
                height: 36,
                borderRadius: 18,
                backgroundColor: colors.accent,
                borderWidth: 3,
                borderColor: colors.background,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Camera size={16} color={colors.textOnAccent} />
            </View>
          </Pressable>
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Button
              label={shownAvatar ? 'Change photo' : 'Add photo'}
              variant="secondary"
              size="md"
              icon={<ImageIcon size={16} color={colors.textPrimary} />}
              onPress={openPhotoMenu}
            />
            {shownAvatar ? (
              <Button
                label="Remove"
                variant="ghost"
                size="md"
                icon={<Trash2 size={16} color={colors.danger} />}
                onPress={() => setAvatar(null)}
              />
            ) : null}
          </View>
          {processingPhoto ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <ActivityIndicator color={colors.accent} />
              <Text variant="caption" color="textSecondary">
                Preparing your photo…
              </Text>
            </View>
          ) : null}
          {photoError ? <InlineMessage tone="error" message={photoError} /> : null}
        </View>

        <TextField
          label="Full name"
          value={fullName}
          onChangeText={setFullName}
          maxLength={80}
          autoCapitalize="words"
          autoComplete="name"
          textContentType="name"
          returnKeyType="done"
          onSubmitEditing={() => void save.run()}
          hint="Your name and photo are shown to family members and on your monthly statements."
          leading={<User size={18} color={colors.textTertiary} />}
        />

        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.sm,
          }}
        >
          <Mail size={16} color={colors.textTertiary} />
          <Text variant="caption" color="textSecondary" style={{ flex: 1 }}>
            {user?.email ?? 'No email'} · your sign-in email can’t be changed here
          </Text>
        </View>

        <Button
          label="Save"
          onPress={() => void save.run()}
          loading={save.loading}
          disabled={processingPhoto}
          fullWidth
        />
      </View>
    </Screen>
  );
}
