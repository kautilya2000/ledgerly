import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";

import { AppError } from "./errors";

/**
 * Profile pictures are stored as a small JPEG data URI in profiles.avatar_url
 * (~15–30 KB at 256 px). That keeps them under the same row-level security as
 * the rest of the profile (only you and your household can read it) and needs
 * no Storage bucket or extra setup in Supabase.
 */
const AVATAR_PX = 256;
const AVATAR_QUALITY = 0.72;
/** Hard cap so a profile row never balloons (base64 of a 256 px JPEG is far below this). */
const MAX_DATA_URI_LENGTH = 120_000;

export type AvatarSource = "library" | "camera";

/**
 * Let the user pick (or take) a square photo and return it as a compact data
 * URI, or null if they cancelled.
 */
export async function pickAvatar(source: AvatarSource): Promise<string | null> {
  const permission =
    source === "camera"
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    throw new AppError(
      "permission_denied",
      source === "camera"
        ? "Allow camera access in Settings to take a profile photo."
        : "Allow photo access in Settings to choose a profile photo.",
    );
  }

  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: ["images"],
    allowsEditing: true,
    aspect: [1, 1],
    quality: 1,
    cameraType: ImagePicker.CameraType.front,
  };
  const result =
    source === "camera"
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled || !result.assets[0]) return null;

  const asset = result.assets[0];
  const context = ImageManipulator.manipulate(asset.uri);
  // Crop to a centred square in case the editor wasn't used (e.g. some Android galleries).
  const side = Math.min(asset.width, asset.height);
  if (asset.width !== asset.height && side > 0) {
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
  if (!saved.base64)
    throw new AppError(
      "avatar_failed",
      "Couldn’t process that photo. Try another one.",
    );

  const dataUri = `data:image/jpeg;base64,${saved.base64}`;
  if (dataUri.length > MAX_DATA_URI_LENGTH)
    throw new AppError(
      "avatar_too_large",
      "That photo is too large. Try another one.",
    );
  return dataUri;
}
