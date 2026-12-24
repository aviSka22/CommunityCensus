import { router } from 'expo-router';

import type { Collection, Mark } from '@/services/collection';
import { appForm } from '@/services/collection/app-form';

import { FAMILY_OF_FIVE } from '../fill/fill-form';
import { numberAsked } from '../to-driver';

import { enterAll } from './enter-households';
import type { Action } from './sections';

const TIMES = 10;
/** Longer than a page takes to show what was answered on it, which is no part of what follows. */
const SETTLED_MS = 300;
/** What has not come by then never will. */
const LONGEST_MS = 10_000;
const LOOK_MS = 10;

const pause = (ms: number) => new Promise<void>((goOn) => setTimeout(goOn, ms));

/** Does what a button does, and waits until that was timed: then its page is on the screen. */
async function press(mark: Mark, button: () => Promise<void>): Promise<void> {
  const taken = () => appForm.timing.taken()[mark];
  await pause(SETTLED_MS);
  const before = taken();
  await button();
  // From the second time on the family is on the phone. The page that asks about it is no step.
  const isAsked = () => appForm.state().stage === 'duplicate';
  const goesOn = () => taken() !== before || isAsked();
  for (let ms = 0; !goesOn() && ms < LONGEST_MS; ms += LOOK_MS) await pause(LOOK_MS);
}

/** The app's form with its pages on the screen, from Home on. */
const onTheScreen = (form: Collection): Collection => ({
  ...form,
  start: () =>
    press('add_household', () => {
      const opened = form.start();
      router.push('/household');
      return opened;
    }),
  next: (passed) => press('step', () => form.next(passed)),
  passDuplicate: () => press('step', () => form.passDuplicate()),
  save: () => press('save', () => form.save()),
  async close() {
    await form.close();
    // Its page still leads to Home by itself, and must not do that from a page opened since.
    await pause(SETTLED_MS);
  },
});

/**
 * Enters `family-of-five` ten times through the pages that a member sees, so that their times can
 * be read here: Add household, one step to the next, and Save (S12, FV-S12-01).
 */
export const measureForm: Action = {
  id: 'measure-form',
  words: 'self_check.measure',

  async run() {
    const { hasBegun, lines } = await enterAll({
      count: TIMES,
      form: onTheScreen(appForm),
      household: () => FAMILY_OF_FIVE,
      // The form stands before this screen as long as it runs.
      isStillThere: () => true,
    });
    if (hasBegun) router.navigate({ pathname: '/self-check', params: numberAsked() });
    return lines;
  },
};
