import * as Device from 'expo-device';
import { Platform } from 'react-native';

import { readAppInfo } from '@/services/app-info';
import type { PhoneFacts } from '@/services/sync/checkin-report';
import { readCipherVersion } from '@/storage/database';
import { expoFiles, expoStorage } from '@/storage/expo';

const MB = 1024 * 1024;

let cipher = '';
/** Asked once: it is that of the app. It takes the opening of a database, if only of an empty one. */
async function cipherVersion(): Promise<string> {
  cipher ||= await readCipherVersion(expoStorage).catch(() => '');
  return cipher;
}

function freeMb(): number | null {
  try {
    return Math.floor(expoFiles.freeBytes() / MB);
  } catch {
    return null;
  }
}

/**
 * What the check-in says of the app and of the phone. Of the phone it names the maker's model, and
 * never the name that somebody gave to it: that can be the name of a person. What the phone cannot
 * say is left open, and keeps no report back.
 */
export const readPhoneFacts = async (): Promise<PhoneFacts> => {
  const { version, buildNumber } = readAppInfo();
  return {
    app_version: version,
    app_build: Number(buildNumber),
    platform: Platform.OS === 'ios' ? 'ios' : 'android',
    os_version: Device.osVersion ?? '',
    model: Device.modelName ?? '',
    cipher_version: await cipherVersion(),
    rooted: await Device.isRootedExperimentalAsync().catch(() => null),
    free_space_mb: freeMb(),
  };
};
