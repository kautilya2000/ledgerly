package expo.modules.carjarvis

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.app.Person
import androidx.core.app.RemoteInput
import androidx.core.graphics.drawable.IconCompat
import org.json.JSONArray
import org.json.JSONObject

/**
 * The "Jarvis" conversation shown in Android Auto (and the phone's shade).
 * It's a standard messaging notification: Android Auto reads new Jarvis
 * messages aloud and lets the driver reply by voice. Each reply is handled by
 * [CarReplyReceiver]; Jarvis's answer is appended here and re-posted.
 */
object CarConversation {
  const val CHANNEL_ID = "jarvis_car"
  const val NOTIFICATION_ID = 47101
  const val KEY_REPLY = "jarvis_reply"
  const val ACTION_REPLY = "expo.modules.carjarvis.REPLY"
  const val ACTION_MARK_READ = "expo.modules.carjarvis.MARK_READ"

  private const val PREFS = "ledgerly_car_conversation"
  private const val KEY_MESSAGES = "messages"
  private const val MAX_MESSAGES = 8

  data class Message(val fromJarvis: Boolean, val text: String, val time: Long)

  private fun prefs(ctx: Context) = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  fun messages(ctx: Context): List<Message> {
    val raw = prefs(ctx).getString(KEY_MESSAGES, "[]") ?: "[]"
    val arr = try { JSONArray(raw) } catch (e: Exception) { JSONArray() }
    return (0 until arr.length()).map {
      val o = arr.getJSONObject(it)
      Message(o.optBoolean("j"), o.optString("t"), o.optLong("at"))
    }
  }

  fun append(ctx: Context, fromJarvis: Boolean, text: String) {
    val list = (messages(ctx) + Message(fromJarvis, text, System.currentTimeMillis())).takeLast(MAX_MESSAGES)
    val arr = JSONArray()
    list.forEach { arr.put(JSONObject().put("j", it.fromJarvis).put("t", it.text).put("at", it.time)) }
    prefs(ctx).edit().putString(KEY_MESSAGES, arr.toString()).apply()
  }

  fun clear(ctx: Context) {
    prefs(ctx).edit().remove(KEY_MESSAGES).apply()
  }

  fun isPosted(ctx: Context): Boolean {
    val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    return nm.activeNotifications.any { it.id == NOTIFICATION_ID }
  }

  fun cancel(ctx: Context) {
    NotificationManagerCompat.from(ctx).cancel(NOTIFICATION_ID)
  }

  private fun smallIcon(ctx: Context): Int {
    val id = ctx.resources.getIdentifier("notification_icon", "drawable", ctx.packageName)
    return if (id != 0) id else ctx.applicationInfo.icon
  }

  private fun ensureChannel(ctx: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    if (nm.getNotificationChannel(CHANNEL_ID) != null) return
    val channel = NotificationChannel(CHANNEL_ID, "Jarvis in the car", NotificationManager.IMPORTANCE_HIGH).apply {
      description = "Log expenses by voice from Android Auto. Jarvis reads its replies aloud in the car."
      setShowBadge(false)
    }
    nm.createNotificationChannel(channel)
  }

  /** (Re)post the conversation. [alert] makes the phone/car announce it (new Jarvis message). */
  fun post(ctx: Context, alert: Boolean) {
    ensureChannel(ctx)
    val icon = smallIcon(ctx)
    val me = Person.Builder().setName("You").setKey("me").build()
    val jarvis = Person.Builder().setName("Jarvis").setKey("jarvis").setBot(true).build()

    val style = NotificationCompat.MessagingStyle(me).setConversationTitle("Jarvis")
    messages(ctx).forEach { style.addMessage(it.text, it.time, if (it.fromJarvis) jarvis else me) }

    val mutable = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) PendingIntent.FLAG_MUTABLE else 0
    val immutable = PendingIntent.FLAG_IMMUTABLE

    val replyPending = PendingIntent.getBroadcast(
      ctx,
      1,
      Intent(ctx, CarReplyReceiver::class.java).setAction(ACTION_REPLY).setPackage(ctx.packageName),
      PendingIntent.FLAG_UPDATE_CURRENT or mutable,
    )
    val replyAction = NotificationCompat.Action.Builder(IconCompat.createWithResource(ctx, icon), "Reply", replyPending)
      .addRemoteInput(RemoteInput.Builder(KEY_REPLY).setLabel("Say an expense").build())
      .setAllowGeneratedReplies(false)
      .setSemanticAction(NotificationCompat.Action.SEMANTIC_ACTION_REPLY)
      .setShowsUserInterface(false)
      .build()

    val readPending = PendingIntent.getBroadcast(
      ctx,
      2,
      Intent(ctx, CarReplyReceiver::class.java).setAction(ACTION_MARK_READ).setPackage(ctx.packageName),
      PendingIntent.FLAG_UPDATE_CURRENT or immutable,
    )
    val readAction = NotificationCompat.Action.Builder(IconCompat.createWithResource(ctx, icon), "Mark as read", readPending)
      .setSemanticAction(NotificationCompat.Action.SEMANTIC_ACTION_MARK_AS_READ)
      .setShowsUserInterface(false)
      .build()

    val open = ctx.packageManager.getLaunchIntentForPackage(ctx.packageName)
    val openPending = open?.let { PendingIntent.getActivity(ctx, 3, it, PendingIntent.FLAG_UPDATE_CURRENT or immutable) }

    // Lock screen shows only "Jarvis", not what was logged.
    val publicVersion = NotificationCompat.Builder(ctx, CHANNEL_ID)
      .setSmallIcon(icon)
      .setContentTitle("Jarvis")
      .setContentText("Reply to log an expense")
      .build()

    val notification = NotificationCompat.Builder(ctx, CHANNEL_ID)
      .setSmallIcon(icon)
      .setStyle(style)
      .setCategory(NotificationCompat.CATEGORY_MESSAGE)
      .setPriority(NotificationCompat.PRIORITY_HIGH)
      .addAction(replyAction)
      .addInvisibleAction(readAction)
      .setContentIntent(openPending)
      .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
      .setPublicVersion(publicVersion)
      .setOnlyAlertOnce(!alert)
      .setSilent(!alert)
      .setAutoCancel(false)
      .build()

    try {
      NotificationManagerCompat.from(ctx).notify(NOTIFICATION_ID, notification)
    } catch (e: SecurityException) {
      // Notifications not allowed; the JS side asks for permission before enabling.
    }
  }
}
