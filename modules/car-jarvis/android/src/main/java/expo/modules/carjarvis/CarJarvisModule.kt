package expo.modules.carjarvis

import io.github.expo.modules.v2.ExpoModule
import io.github.expo.modules.v2.JS
import io.github.expo.modules.v2.Module
import io.github.expo.modules.v2.react.androidContext

/** JS API for the Android Auto "Jarvis" conversation (src/services/carJarvis.ts). */
@ExpoModule("LedgerlyCarJarvis")
class CarJarvisModule : Module() {
  /**
   * "Log from Android Auto" turned on. Jarvis is only in the notifications
   * during a drive: greet now if the car is already showing Android Auto,
   * otherwise wait for the next drive (CarDriveWatcher).
   */
  @JS
  suspend fun start(greeting: String) {
    CarConversation.enable(androidContext, greeting)
    CarConversation.syncWithDrive(androidContext)
  }

  /** On app open: keep Jarvis in the car during a drive, and off the phone's notifications otherwise. */
  @JS
  suspend fun ensure(greeting: String) {
    CarConversation.enable(androidContext, greeting)
    CarConversation.syncWithDrive(androidContext)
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
