package expo.modules.processstart

import android.os.Process
import android.os.SystemClock
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** How long ago the phone started the app's process, in milliseconds. */
class ProcessStartModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("ProcessStart")

    // The same clock on both sides. No change of the time of day touches it.
    Function("sinceStart") {
      (SystemClock.elapsedRealtime() - Process.getStartElapsedRealtime()).toDouble()
    }
  }
}
