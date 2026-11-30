package expo.modules.carjarvis

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import androidx.core.app.RemoteInput
import com.facebook.react.HeadlessJsTaskService

/** Receives a voice reply typed/spoken into the Jarvis conversation and hands it to JS. */
class CarReplyReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != CarConversation.ACTION_REPLY) return // mark-as-read: keep the conversation as is

    val text = RemoteInput.getResultsFromIntent(intent)
      ?.getCharSequence(CarConversation.KEY_REPLY)
      ?.toString()
      ?.trim()
      .orEmpty()

    if (text.isEmpty()) {
      CarConversation.post(context, alert = false)
      return
    }

    // Show the reply right away (this also clears the "sending" state in the car).
    CarConversation.append(context, fromJarvis = false, text = text)
    CarConversation.post(context, alert = false)

    try {
      context.startService(Intent(context, CarReplyTaskService::class.java).putExtra("text", text))
      HeadlessJsTaskService.acquireWakeLockNow(context)
    } catch (e: Exception) {
      CarConversation.append(context, fromJarvis = true, text = "I couldn’t log that right now. Open Ledgerly on your phone and try again.")
      CarConversation.post(context, alert = true)
    }
  }
}
