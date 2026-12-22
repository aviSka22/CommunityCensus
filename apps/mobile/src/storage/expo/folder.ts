import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

import { excludeFromBackup } from '../../../modules/backup-exclusion';
import type { FileSystem } from '../ports';

/** The app's own lasting storage, never a cache, and in no backup of the phone. */
export const folder = () => new Directory(Paths.document, 'census-db');
export const fileIn = (name: string) => new File(folder(), name);

export const expoFiles: FileSystem = {
  prepare() {
    folder().create({ intermediates: true, idempotent: true });
    // An iPhone alone asks for this file by file; Android is told once, in the manifest.
    if (Platform.OS === 'ios') excludeFromBackup(folder().uri);
  },
  names: () =>
    folder()
      .list()
      .map((entry) => entry.name),
  size: (name) => fileIn(name).size,
  // Not the library's `rename`: on Android 7 that copies the file and then deletes it.
  rename: (from, to) => fileIn(from).moveSync(fileIn(to)),
  copy: (from, to) => fileIn(from).copy(fileIn(to)),
  create: (name) => fileIn(name).create(),
  remove: (name) => fileIn(name).delete(),
  checksum(name) {
    const { md5 } = fileIn(name).info({ md5: true });
    if (md5 === undefined) throw new Error('The file cannot be read.');
    return md5;
  },
  freeBytes: () => Paths.availableDiskSpace,
};
