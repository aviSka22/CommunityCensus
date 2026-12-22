import ExpoModulesCore

/// How long ago the phone started the app's process, in milliseconds.
public class ProcessStartModule: Module {
  public func definition() -> ModuleDefinition {
    Name("ProcessStart")

    Function("sinceStart") { () -> Double? in
      guard !wasStartedAhead, let started = processStart() else {
        return nil
      }
      return (Date().timeIntervalSince1970 - started) * 1000
    }
  }
}

/// iOS can start a process long before anybody opens the app, and such a time says nothing.
private var wasStartedAhead = false

/// iOS says it in a variable that is gone once the app has launched, so this looks as early as it can.
public class ProcessStartWatch: ExpoAppDelegateSubscriber {
  public func subscriberDidRegister() {
    wasStartedAhead = ProcessInfo.processInfo.environment["ActivePrewarm"] == "1"
  }
}

/// Seconds since 1970, as the kernel wrote them down for this process.
private func processStart() -> TimeInterval? {
  var process = kinfo_proc()
  var size = MemoryLayout<kinfo_proc>.stride
  var name: [Int32] = [CTL_KERN, KERN_PROC, KERN_PROC_PID, getpid()]
  guard sysctl(&name, UInt32(name.count), &process, &size, nil, 0) == 0 else {
    return nil
  }
  let started = process.kp_proc.p_un.__p_starttime
  return TimeInterval(started.tv_sec) + TimeInterval(started.tv_usec) / 1_000_000
}
