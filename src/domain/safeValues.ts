/**
 * Checks for values that come back from the database but may have been written
 * by another family member (or a modified app), before this phone acts on them.
 */

/**
 * A statement's `file_name` as a plain file name. The app opens, shares and
 * deletes files by this name, so "../" must never reach outside its folder.
 */
export function safeFileName(name: string): string {
  const plain = name
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/^[.-]+/, '')
    .slice(0, 200);
  return plain || 'statement.pdf';
}

/**
 * Profile photos are either stored inline (photos chosen in the app) or
 * Google's (from Google sign-in). Anything else isn't loaded: a photo on some
 * other server would tell its owner when and from where you open the app.
 */
export function safeAvatarUri(uri: string | null | undefined): string | null {
  if (!uri) return null;
  if (/^data:image\/(?:jpeg|png|webp);base64,/.test(uri)) return uri;
  return /^https:\/\/(?:[a-z0-9-]+\.)+googleusercontent\.com\//i.test(uri) ? uri : null;
}
