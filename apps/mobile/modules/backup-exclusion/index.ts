import { requireNativeModule } from 'expo';

/** Only the iPhone has it. Android's backup is off as a whole, by the app's manifest. */
interface BackupExclusion {
  exclude(folder: string): void;
  isExcluded(folder: string): boolean;
}

const native = () => requireNativeModule<BackupExclusion>('BackupExclusion');

/** Keeps a folder that is there, and everything in it, out of the phone's own backups. */
export const excludeFromBackup = (folder: string): void => native().exclude(folder);
export const isExcludedFromBackup = (folder: string): boolean => native().isExcluded(folder);
