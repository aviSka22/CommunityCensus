import type { Collection } from '@/services/collection';
import { appForm } from '@/services/collection/app-form';
import { localStore } from '@/services/local-store';
import { places } from '@/services/places/app-places';

import { fillForm, givenHousehold, HOUSEHOLDS_GIVEN, type GivenHousehold } from '../fill/fill-form';

import type { Action, Line, StillThere } from './sections';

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
  if (appForm.state().stage !== 'closed') return 'form_open';
  return (await store.listDrafts()).length > 0 ? 'draft_waits' : null;
}

/** One household, from the first answer to the tick. */
async function enter(form: Collection, household: GivenHousehold): Promise<Stop | null> {
  const isFilled = (await fillForm(form, places, household)) === 'filled';
  if (isFilled) await form.save();
  const isSaved = form.state().stage === 'saved';
  await form.close();
  return isSaved ? null : isFilled ? 'not_saved' : 'not_filled';
}

interface Entering {
  readonly count: number;
  /** The app's own form, or one that also shows its pages. */
  readonly form: Collection;
  /** The one that a phone gets which holds so many: no family is entered twice. */
  readonly household: (number: number) => GivenHousehold;
  readonly isStillThere: StillThere;
}

/** Enters so many households, unless something stops it, and tells of it. */
export async function enterAll({ count, form, household, isStillThere }: Entering) {
  let stop = await reasonNotTo();
  const hasBegun = stop === null;
  const held = ((await localStore.records()?.listRecords()) ?? []).length;
  let entered = 0;
  while (stop === null && entered < count) {
    stop = isStillThere() ? await enter(form, household(held + entered)) : 'left';
    if (stop === null) entered += 1;
  }
  const lines: Line[] = [
    {
      id: 'entered',
      words: 'self_check.entered',
      value: `${entered} of ${count}`,
      ok: entered === count,
    },
  ];
  if (stop !== null) {
    lines.push({ id: 'stopped', words: 'self_check.stopped', value: stop, ok: false });
  }
  return { hasBegun, lines };
}

/** As many as the plan's limits are said for: those of Home, My entries and a household (S18). */
const FULL = 500;

/** Enters as many as are missing until the phone holds so many. */
export async function fillUpTo(most: number, isStillThere: StillThere): Promise<readonly Line[]> {
  const held = ((await localStore.records()?.listRecords()) ?? []).length;
  const { lines } = await enterAll({
    count: Math.max(0, most - held),
    form: appForm,
    household: givenHousehold,
    isStillThere,
  });
  appForm.timing.forget();
  return lines.map((line) => ({ ...line, id: `fill-${line.id}` }));
}
export const fillPhone: Action = {
  id: 'fill-phone',
  words: 'self_check.fill',
  run: (isStillThere) => fillUpTo(FULL, isStillThere),
};

/** Enters the 20 synthetic households of the fixture. Pressed again, it enters 20 others. */
export const enterHouseholds: Action = {
  id: 'enter-households',
  words: 'self_check.enter',

  async run(isStillThere) {
    const { lines } = await enterAll({
      count: HOUSEHOLDS_GIVEN,
      form: appForm,
      household: givenHousehold,
      isStillThere,
    });
    // No page of the form was drawn, so none of its times may be taken from this.
    appForm.timing.forget();
    return lines;
  },
};
