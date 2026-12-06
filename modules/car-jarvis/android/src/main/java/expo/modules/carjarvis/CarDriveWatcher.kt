package expo.modules.carjarvis

import android.app.AlarmManager
import android.app.PendingIntent
import android.bluetooth.BluetoothDevice
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.SystemClock
import android.util.Log

/**
 * Notices when the phone starts projecting to Android Auto and greets the
 * driver, so the Jarvis conversation appears in the car as a new message
 * (Android Auto only lists conversations with a message from this drive).
 *
 * Android Auto shares its connection state through a content provider (the
 * one androidx.car.app's CarConnection reads), but its change broadcast can't
 * wake an app that isn't running. The car's Bluetooth connection can
 * (ACL_CONNECTED is exempt from Android's background-broadcast limits), and
 * projection starts some seconds after it, so [CarConnectReceiver] re-checks
 * on a short alarm chain. Alarms, not JobScheduler: some phones (vivo) hold
 * background jobs back indefinitely, while broadcasts still arrive.
 */
object CarDriveWatcher {
  private const val AUTHORITY_URI = "content://androidx.car.app.connection"
  private const val COLUMN_STATE = "CarConnectionState"
  const val ACTION_CAR_CONNECTION_UPDATED = "androidx.car.app.connection.action.CAR_CONNECTION_UPDATED"
  const val ACTION_CHECK = "expo.modules.carjarvis.CHECK_DRIVE"
  const val EXTRA_ATTEMPT = "attempt"
  const val TAG = "LedgerlyCar"

  /** CarConnection.CONNECTION_TYPE_PROJECTION */
  private const val TYPE_PROJECTION = 2

  /** Wireless Android Auto can take a minute or more after Bluetooth connects: ~4 minutes of checks. */
  private const val CHECK_EVERY_MS = 15_000L
  private const val MAX_ATTEMPTS = 16

  /** True while this phone is projecting to an Android Auto head unit. */
  fun isProjecting(ctx: Context): Boolean = try {
    ctx.contentResolver.query(Uri.parse(AUTHORITY_URI), arrayOf(COLUMN_STATE), null, null, null)?.use { c ->
      val col = c.getColumnIndex(COLUMN_STATE)
      col >= 0 && c.moveToNext() && c.getInt(col) == TYPE_PROJECTION
    } ?: false
  } catch (e: Exception) {
    false // Android Auto not installed / provider unavailable
  }

  /** One check: greet if the car is showing Android Auto, otherwise check again shortly. */
  fun check(ctx: Context, attempt: Int) {
    if (!CarConversation.isEnabled(ctx)) {
      Log.i(TAG, "car connect event ignored: Log from Android Auto is off")
      cancel(ctx)
      return
    }
    if (isProjecting(ctx)) {
      Log.i(TAG, "Android Auto is projecting: greeting")
      cancel(ctx)
      CarConversation.greetForDrive(ctx)
      return
    }
    if (attempt >= MAX_ATTEMPTS) {
      Log.i(TAG, "no Android Auto after $attempt checks; giving up")
      return
    }
    scheduleCheck(ctx, attempt + 1)
  }

  private fun checkIntent(ctx: Context, attempt: Int): PendingIntent = PendingIntent.getBroadcast(
    ctx,
    47102,
    Intent(ctx, CarConnectReceiver::class.java)
      .setAction(ACTION_CHECK)
      .putExtra(EXTRA_ATTEMPT, attempt)
      .addFlags(Intent.FLAG_RECEIVER_FOREGROUND),
    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
  )

  private fun scheduleCheck(ctx: Context, attempt: Int) {
    val am = ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    val at = SystemClock.elapsedRealtime() + CHECK_EVERY_MS
    val pi = checkIntent(ctx, attempt)
    try {
      val exact = Build.VERSION.SDK_INT < Build.VERSION_CODES.S || am.canScheduleExactAlarms()
      if (exact) {
        am.setExactAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, at, pi)
      } else {
        am.setAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, at, pi)
      }
      Log.i(TAG, "waiting for Android Auto (check $attempt, exact=$exact)")
    } catch (e: Exception) {
      Log.w(TAG, "couldn't schedule the next check", e)
    }
  }

  fun cancel(ctx: Context) {
    (ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager).cancel(checkIntent(ctx, 0))
  }
}

/** Woken by the car's Bluetooth, Android Auto's own broadcast (if it reaches us) and the re-check alarm. */
class CarConnectReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    Log.i(CarDriveWatcher.TAG, "car connect event: ${intent.action}")
    when (intent.action) {
      BluetoothDevice.ACTION_ACL_CONNECTED,
      CarDriveWatcher.ACTION_CAR_CONNECTION_UPDATED -> CarDriveWatcher.check(context, 0)
      CarDriveWatcher.ACTION_CHECK -> CarDriveWatcher.check(context, intent.getIntExtra(CarDriveWatcher.EXTRA_ATTEMPT, 0))
    }
  }
}
