import { router } from 'expo-router';

import type { Collection, Mark } from '@/services/collection';
import { appForm } from '@/services/collection/app-form';

import { givenFamily } from '../fill/fill-form';
import { numberAsked } from '../to-driver';

import { enterAll } from './enter-households';
import { settled, untilTimed } from './press-timed';
import type { Action } from './sections';

const TIMES = 10;

const press = (mark: Mark, button: () => Promise<void>): Promise<void> =>
  untilTimed(() => appForm.timing.taken()[mark], button).then(() => undefined);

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
  save: () => press('save', () => form.save()),
  async close() {
    await form.close();
    // Its page still leads to Home by itself, and must not do that from a page opened since.
    await settled();
  },
});

function familyOfFive(number: number) {
  const family = givenFamily(`family-of-five-${number}`);
  if (family === null) throw new Error('There is no family of five.');
  return family;
}

/**
 * Enters ten families of five through the pages that a member sees, so that their times can be read
 * here: Add household, one step to the next, and Save (S12, FV-S12-01).
 */
export const measureForm: Action = {
  id: 'measure-form',
  words: 'self_check.measure',

  async run() {
    const { hasBegun, lines } = await enterAll({
      count: TIMES,
      form: onTheScreen(appForm),
      household: familyOfFive,
      // The form stands before this screen as long as it runs.
      isStillThere: () => true,
    });
    if (hasBegun) router.navigate({ pathname: '/self-check', params: numberAsked() });
    return lines;
  },
};
