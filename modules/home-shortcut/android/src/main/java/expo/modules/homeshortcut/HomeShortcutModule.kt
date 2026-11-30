package expo.modules.homeshortcut

import android.content.Intent
import android.graphics.BitmapFactory
import android.net.Uri
import androidx.core.content.pm.ShortcutInfoCompat
import androidx.core.content.pm.ShortcutManagerCompat
import androidx.core.graphics.drawable.IconCompat
import io.github.expo.modules.v2.ExpoModule
import io.github.expo.modules.v2.JS
import io.github.expo.modules.v2.Module
import io.github.expo.modules.v2.react.androidContext

/**
 * Pins a single-icon shortcut to the home screen (the size of an app icon).
 * Some launchers, such as vivo's, give every third-party widget at least
 * 2x2 cells, so a pinned shortcut is the only way to get a 1-cell mic.
 */
@ExpoModule("LedgerlyHomeShortcut")
class HomeShortcutModule : Module() {
  /** Close the Jarvis card over the home screen (QuickCaptureActivity listens for this broadcast). */
  @JS
  suspend fun closeQuickCapture() {
    val ctx = androidContext
    ctx.sendBroadcast(Intent("${ctx.packageName}.CLOSE_QUICK_CAPTURE").setPackage(ctx.packageName))
  }

  @JS
  suspend fun isSupported(): Boolean = ShortcutManagerCompat.isRequestPinShortcutSupported(androidContext)

  /**
   * Asks the launcher to pin a shortcut that opens [uri]. [iconName] is a
   * drawable-nodpi resource holding a full-bleed adaptive-icon bitmap.
   * Returns false if the launcher can't pin shortcuts.
   */
  @JS
  suspend fun pin(id: String, label: String, uri: String, iconName: String): Boolean {
    val ctx = androidContext
    if (!ShortcutManagerCompat.isRequestPinShortcutSupported(ctx)) return false

    val resId = ctx.resources.getIdentifier(iconName, "drawable", ctx.packageName)
    val bitmap = if (resId != 0) BitmapFactory.decodeResource(ctx.resources, resId) else null
    val icon = if (bitmap != null) {
      IconCompat.createWithAdaptiveBitmap(bitmap)
    } else {
      IconCompat.createWithResource(ctx, ctx.applicationInfo.icon)
    }

    val intent = Intent(Intent.ACTION_VIEW, Uri.parse(uri)).setPackage(ctx.packageName)
    val info = ShortcutInfoCompat.Builder(ctx, id)
      .setShortLabel(label)
      .setLongLabel(label)
      .setIcon(icon)
      .setIntent(intent)
      .build()
    return ShortcutManagerCompat.requestPinShortcut(ctx, info, null)
  }
}
