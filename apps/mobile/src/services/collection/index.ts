import { useSyncExternalStore } from 'react';

import { localStore } from '@/services/local-store';
import { expoClock, expoFiles } from '@/storage/expo';

import { createCollection, type CollectionState } from './fixed/flow';
import { createTiming } from './timing';

export type { Collection, CollectionState, Trouble } from './fixed/flow';
export * from './fixed/fixed-form';
export { isGiven, type Problem, type Problems } from './fixed/hard-checks';
export { MARKS, median, type Mark } from './timing';

export const collection = createCollection({
  records: () => localStore.records(),
  freeBytes: () => expoFiles.freeBytes(),
  clock: expoClock,
  timing: createTiming(() => performance.now()),
});

localStore.subscribe(collection.followMember);

export function useCollection(): CollectionState {
  return useSyncExternalStore(collection.subscribe, collection.state, collection.state);
}
