package expo.modules.carjarvis

import android.content.Intent
import com.facebook.react.HeadlessJsTaskService
import com.facebook.react.bridge.Arguments
import com.facebook.react.jstasks.HeadlessJsTaskConfig

/** Runs the "LedgerlyCarReply" JS task (index.ts) for one reply. */
class CarReplyTaskService : HeadlessJsTaskService() {
  override fun getTaskConfig(intent: Intent?): HeadlessJsTaskConfig? {
    val text = intent?.getStringExtra("text") ?: return null
    val data = Arguments.createMap().apply { putString("text", text) }
    return HeadlessJsTaskConfig("LedgerlyCarReply", data, 45_000, true)
  }
}
