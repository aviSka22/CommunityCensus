import ExpoModulesCore

/// The attribute covers a folder and everything in it, in iCloud and in a backup on a computer.
public class BackupExclusionModule: Module {
  public func definition() -> ModuleDefinition {
    Name("BackupExclusion")

    Function("exclude") { (folder: URL) in
      var values = URLResourceValues()
      values.isExcludedFromBackup = true
      var target = folder
      try target.setResourceValues(values)
    }

    Function("isExcluded") { (folder: URL) -> Bool in
      let values = try folder.resourceValues(forKeys: [.isExcludedFromBackupKey])
      return values.isExcludedFromBackup ?? false
    }
  }
}
