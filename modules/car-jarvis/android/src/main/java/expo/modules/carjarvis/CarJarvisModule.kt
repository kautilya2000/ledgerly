package expo.modules.carjarvis

import io.github.expo.modules.v2.ExpoModule
import io.github.expo.modules.v2.JS
import io.github.expo.modules.v2.Module
import io.github.expo.modules.v2.react.androidContext

/** JS API for the Android Auto "Jarvis" conversation (src/services/carJarvis.ts). */
@ExpoModule("LedgerlyCarJarvis")
class CarJarvisModule : Module() {
  /** Start a fresh conversation with Jarvis's greeting (posted silently). */
  @JS
  suspend fun start(greeting: String) {
    CarConversation.enable(androidContext, greeting)
    CarConversation.clear(androidContext)
    CarConversation.append(androidContext, fromJarvis = true, text = greeting)
    CarConversation.post(androidContext, alert = false)
  }

  /** Re-post the conversation if it was swiped away (e.g. on app launch), keeping its history. */
  @JS
  suspend fun ensure(greeting: String) {
    CarConversation.enable(androidContext, greeting)
    if (CarDriveWatcher.isProjecting(androidContext)) {
      // Opened the app while connected to the car: make sure the car shows Jarvis.
      CarConversation.greetForDrive(androidContext)
      if (CarConversation.isPosted(androidContext)) return
    }
    if (CarConversation.isPosted(androidContext)) return
    if (CarConversation.messages(androidContext).isEmpty()) {
      CarConversation.append(androidContext, fromJarvis = true, text = greeting)
    }
    CarConversation.post(androidContext, alert = false)
  }

  /** Jarvis's answer to a reply; announced so Android Auto reads it aloud. */
  @JS
  suspend fun reply(text: String) {
    CarConversation.append(androidContext, fromJarvis = true, text = text)
    CarConversation.post(androidContext, alert = true)
  }

  @JS
  suspend fun stop() {
    CarConversation.disable(androidContext)
    CarDriveWatcher.cancel(androidContext)
    CarConversation.cancel(androidContext)
    CarConversation.clear(androidContext)
  }
}
