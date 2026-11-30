import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

interface HomeShortcutModule {
  closeQuickCapture(): Promise<void>;
  isSupported(): Promise<boolean>;
  pin(id: string, label: string, uri: string, iconName: string): Promise<boolean>;
}

/** Local Android module in modules/home-shortcut (absent on iOS/web). */
const native =
  Platform.OS === 'android' ? requireOptionalNativeModule<HomeShortcutModule>('LedgerlyHomeShortcut') : null;

/** Drawable written by plugins/withAndroidVoiceShortcuts.js from assets/images/shortcut-jarvis.png. */
const JARVIS_ICON = 'ledgerly_shortcut_jarvis';
/** Opens the Jarvis card over the home screen, not the full app (plugins/withQuickCapture.js). */
const JARVIS_URI = 'ledgerly-capture://jarvis';

/** True if this phone's launcher can pin a shortcut to the home screen. */
export async function canPinJarvisShortcut(): Promise<boolean> {
  if (!native) return false;
  try {
    return await native.isSupported();
  } catch {
    return false;
  }
}

/**
 * Ask the launcher to add a one-cell "Jarvis" mic icon to the home screen.
 * The launcher shows its own confirmation. Returns false if unsupported.
 */
export async function pinJarvisShortcut(): Promise<boolean> {
  if (!native) return false;
  return native.pin('jarvis_mic', 'Jarvis', JARVIS_URI, JARVIS_ICON);
}

/** Close the Jarvis card shown over the home screen. Returns false if it couldn't be asked to. */
export async function closeQuickCapture(): Promise<boolean> {
  if (!native) return false;
  try {
    await native.closeQuickCapture();
    return true;
  } catch {
    return false;
  }
}
