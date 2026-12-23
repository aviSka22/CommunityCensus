import { Directory, Paths } from 'expo-file-system';
import { getLoadedFonts } from 'expo-font';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import {
  expoFiles,
  expoKeyStore,
  expoRandom,
  expoSha256,
  expoStorage,
  phoneKeys,
} from '@/storage/expo';
import { createDatabaseKeys } from '@/storage/key-manager';

import { isExcludedFromBackup } from '../../../../modules/backup-exclusion';

import type { MemberFileParts } from '../search';

import type { ToolchainParts } from './checks';

/**
 * React Native draws with whatever font file the app carries in this folder. `getLoadedFonts` asks
 * for the folder with a slash behind its name, and Android 7 answers that with an empty list.
 */
const fontsInTheApp = () =>
  new Directory('asset:///fonts').list().map((file) => file.name.replace(/\.ttf$/, ''));

export const phoneParts: ToolchainParts = {
  storage: expoStorage,
  files: expoFiles,
  // Android's backup is off as a whole; `tools/checks/backup-exclusion` reads the built manifest.
  isOutOfBackup: () =>
    Platform.OS !== 'ios' || isExcludedFromBackup(new Directory(Paths.document, 'census-db').uri),
  sha256: expoSha256,
  keyStore: { ...expoKeyStore, remove: (key) => SecureStore.deleteItemAsync(key) },
  fonts: () => (Platform.OS === 'android' ? fontsInTheApp() : getLoadedFonts()),
};

/** What it takes to look into a member's file beside the app itself. */
export const memberFileParts: MemberFileParts = {
  storage: expoStorage,
  keys: createDatabaseKeys(phoneKeys, expoRandom),
};
