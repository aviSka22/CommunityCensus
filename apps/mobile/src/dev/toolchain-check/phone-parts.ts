import { Directory, Paths } from 'expo-file-system';
import { getLoadedFonts } from 'expo-font';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import { expoFiles, expoKeyStore, expoSha256, expoStorage } from '@/storage/expo';

import { isExcludedFromBackup } from '../../../modules/backup-exclusion';

import type { ToolchainParts } from './checks';

export const phoneParts: ToolchainParts = {
  storage: expoStorage,
  files: expoFiles,
  // Android's backup is off as a whole; `tools/checks/backup-exclusion` reads the built manifest.
  isOutOfBackup: () =>
    Platform.OS !== 'ios' || isExcludedFromBackup(new Directory(Paths.document, 'census-db').uri),
  sha256: expoSha256,
  keyStore: { ...expoKeyStore, remove: (key) => SecureStore.deleteItemAsync(key) },
  fonts: getLoadedFonts,
};
