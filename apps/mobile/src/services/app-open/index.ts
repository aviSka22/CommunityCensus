import { File, Paths } from 'expo-file-system';
import { AppState } from 'react-native';

import { readAppInfo } from '@/services/app-info';

import { sinceProcessStart } from '../../../modules/process-start';

import { createAppOpen } from './app-open';

/** Ten numbers. They say nothing of anybody, and the phone may clear them away. */
const file = () => new File(Paths.cache, 'app-open.json');

/** The app as members have it times nothing and keeps nothing. */
const isTestBuild = readAppInfo().variant !== 'production';

export const appOpen = createAppOpen({
  // A phone can start the app in the background. Home then stands there before nobody.
  sinceStart: () =>
    isTestBuild && AppState.currentState !== 'background' ? sinceProcessStart() : null,
  kept: { read: () => file().textSync(), write: (text) => file().writeSync(text) },
});
