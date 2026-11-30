import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import { AppError } from './errors';

/**
 * Profile pictures are stored as a small JPEG data URI in profiles.avatar_url
 * (~8–15 KB at 192 px). That keeps them under the same row-level security as
 * the rest of the profile (only you and your household can read it) and needs
 * no Storage bucket or extra setup in Supabase.
 */
const AVATAR_PX = 192;
const AVATAR_QUALITY = 0.6;
/** Hard cap so a profile row never balloons. */
const MAX_DATA_URI_LENGTH = 80_000;
const PROCESS_TIMEOUT_MS = 20000;

export type AvatarSource = 'library' | 'camera';

function log(step: string, extra?: unknown) {
  // Shows in `adb logcat -s ReactNativeJS` on release builds; no image data is logged.
  console.log(`[avatar] ${step}`, extra ?? '');
}

function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => setTimeout(() => reject(new AppError('timeout', message)), ms)),
  ]);
}

/**
 * Let the user pick (or take) a square photo and return it as a compact data
 * URI, or null if they cancelled. `onProcessing` fires once a photo has been
 * chosen and is being shrunk.
 */
export async function pickAvatar(source: AvatarSource, onProcessing?: () => void): Promise<string | null> {
  const permission =
    source === 'camera'
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    throw new AppError(
      'permission_denied',
      source === 'camera'
        ? 'Allow camera access in Settings to take a profile photo.'
        : 'Allow photo access in Settings to choose a profile photo.',
    );
  }

  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [1, 1],
    // Let the picker do a first downscale so the manipulator has less to chew on.
    quality: 0.8,
    cameraType: ImagePicker.CameraType.front,
  };
  const result =
    source === 'camera'
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled || !result.assets[0]) {
    log('cancelled');
    return null;
  }

  const asset = result.assets[0];
  log('picked', { width: asset.width, height: asset.height });
  onProcessing?.();

  const dataUri = await withTimeout(
    (async () => {
      const context = ImageManipulator.manipulate(asset.uri);
      // Crop to a centred square in case the editor wasn't used (some Android galleries skip it).
      const side = Math.min(asset.width, asset.height);
      if (asset.width > 0 && asset.height > 0 && asset.width !== asset.height) {
        context.crop({
          originX: (asset.width - side) / 2,
          originY: (asset.height - side) / 2,
          width: side,
          height: side,
        });
      }
      context.resize({ width: AVATAR_PX, height: AVATAR_PX });
      const image = await context.renderAsync();
      const saved = await image.saveAsync({
        format: SaveFormat.JPEG,
        compress: AVATAR_QUALITY,
        base64: true,
      });
      if (!saved.base64) throw new AppError('avatar_failed', 'Couldn’t process that photo. Try another one.');
      return `data:image/jpeg;base64,${saved.base64}`;
    })(),
    PROCESS_TIMEOUT_MS,
    'Processing that photo took too long. Try another one.',
  );

  log('processed', { bytes: dataUri.length });
  if (dataUri.length > MAX_DATA_URI_LENGTH)
    throw new AppError('avatar_too_large', 'That photo is too large. Try another one.');
  return dataUri;
}
