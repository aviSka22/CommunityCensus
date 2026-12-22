import { localStore } from '@/services/local-store';
import { expoClock, expoFiles, expoRandom } from '@/storage/expo';

import { createCollection } from './flow';
import { createTiming } from './timing';

/**
 * The app's one form, for `CollectionProvider`. No screen takes it from here: it is given to them,
 * so that practice can give them another one (S20).
 */
export const appForm = createCollection({
  records: () => localStore.records(),
  forms: () => localStore.forms(),
  freeBytes: () => expoFiles.freeBytes(),
  clock: expoClock,
  random: expoRandom,
  timing: createTiming(() => performance.now()),
  lookups: {},
});

localStore.subscribe(appForm.followMember);
