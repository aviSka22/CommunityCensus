import { collection } from '@/services/collection';
import { localStore } from '@/services/local-store';

import { fillForm, givenHousehold, HOUSEHOLDS_GIVEN } from '../fill/fill-form';

import type { Action, StillThere } from './sections';

/** Why it did not begin, or did not get to the end. */
type Stop =
  | 'nobody_signed_in'
  /** The member has a form open or unfinished. It is theirs, and nothing is put into it. */
  | 'form_open'
  | 'draft_waits'
  | 'not_filled'
  | 'not_saved'
  | 'left';

async function reasonNotTo(): Promise<Stop | null> {
  const store = localStore.records();
  if (store === null) return 'nobody_signed_in';
  if (collection.state().stage !== 'closed') return 'form_open';
  return (await store.listDrafts()).length > 0 ? 'draft_waits' : null;
}

/** One household through the same service as the form's screens, from the first answer to the tick. */
async function enter(number: number): Promise<Stop | null> {
  const isFilled = (await fillForm(collection, givenHousehold(number))) === 'filled';
  if (isFilled) await collection.save();
  const isSaved = collection.state().stage === 'saved';
  await collection.close();
  return isSaved ? null : isFilled ? 'not_saved' : 'not_filled';
}

async function enterAll(isStillThere: StillThere): Promise<readonly [number, Stop | null]> {
  let stop = await reasonNotTo();
  let entered = 0;
  while (stop === null && entered < HOUSEHOLDS_GIVEN) {
    stop = isStillThere() ? await enter(entered) : 'left';
    if (stop === null) entered += 1;
  }
  // No page of the form was drawn, so none of its times may be taken from this.
  collection.timing.forget();
  return [entered, stop];
}

/** Enters the 20 synthetic households of the fixture. Pressed again, it enters 20 more. */
export const enterHouseholds: Action = {
  id: 'enter-households',
  words: 'self_check.enter',

  async run(isStillThere) {
    const [entered, stop] = await enterAll(isStillThere);
    return [
      {
        id: 'entered',
        words: 'self_check.entered',
        value: `${entered} of ${HOUSEHOLDS_GIVEN}`,
        ok: entered === HOUSEHOLDS_GIVEN,
      },
      ...(stop === null
        ? []
        : [{ id: 'stopped', words: 'self_check.stopped', value: stop, ok: false } as const]),
    ];
  },
};
