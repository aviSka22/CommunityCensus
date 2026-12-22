import { localStore } from '@/services/local-store';
import { expoClock, expoFiles, expoRandom } from '@/storage/expo';

import versionOne from '../../../../../data/reference/forms/form-v0001.json';

import { createCollection } from './flow';
import { createTiming } from './timing';
import type { Forms } from './types';

const VERSION_1 = {
  versionNo: 1,
  status: 'published',
  startsAt: null,
  definition: versionOne,
} as const;
/** The version that comes with the app. S10's store of the versions takes its place. */
const FORM_OF_THE_APP: Forms = {
  versions: () => [VERSION_1],
  get: (versionNo) => (versionNo === VERSION_1.versionNo ? VERSION_1 : null),
};

/**
 * The app's one form, for `CollectionProvider`. No screen takes it from here: it is given to them,
 * so that practice can give them another one (S20).
 */
export const appForm = createCollection({
  records: () => localStore.records(),
  forms: () => FORM_OF_THE_APP,
  freeBytes: () => expoFiles.freeBytes(),
  clock: expoClock,
  random: expoRandom,
  timing: createTiming(() => performance.now()),
  lookups: {},
});

localStore.subscribe(appForm.followMember);
