/** @jest-environment node */
import { NoAnswer, ServerError } from '@/network/errors';
import { chance } from '@/services/record-store/testing';

import { FRESH_MS, NotUnlocked, SignInFirst } from './step-up';
import { cutTheLine, readyToConfirm, settle } from './testing';

/** So many walks, and so many risky actions in each of them. */
const WALKS = 60;
const ACTIONS = 12;
/** Pressed so often at most, whatever comes in between. Then all is well, and it has to be done. */
const PRESSES = 6;

const SECOND = 1000;
const saying = (code: string) => ({ error: { code, message: { kn: 'ಇಲ್ಲ.', en: 'No.' } } });
const ROUTES = ['probe', 'challenge', 'secret'] as const;
const TROUBLES = [
  ...['none', 'none', 'it never comes', 'its answer is lost', 'it takes too long'],
  ...['the action is refused', 'the server breaks', 'it breaks when all is done'],
  'the server has lost the secret',
  ...['the server has another secret', 'the question is closed', 'a new sign-in'],
] as const;

/** What all walks have come by. A walk that never meets a trouble proves nothing of it. */
const met = { answers: 0, lost: 0, refused: 0, signIns: 0, locked: 0, twice: 0, unlocks: 0 };

async function walk(seed: number) {
  const pick = chance(seed);
  const world = await readyToConfirm();
  const { app, server, clock, signIn } = world;
  const bodies = () => server.done.map((body) => (JSON.parse(body) as { number: number }).number);
  /** What came in the way, for the message of a walk that fails. */
  const story: string[] = [];
  const well = () => {
    [server.arriving, server.leaving, server.refusal] = [() => undefined, () => undefined, null];
    server.instead = () => null;
  };

  for (let number = 1; number <= ACTIONS; number += 1) {
    const action = app.stepUp.action('post', '/v1/step-up/probe', { body: { number } });
    const doneBefore = () => bodies().filter((one) => one === number).length;
    /** By `elapsed`: when the member unlocked for this action last. */
    let unlockedAt = -Infinity;
    let answered = false;
    for (let press = 1; !answered; press += 1) {
      const trouble = press > PRESSES ? 'none' : pick(TROUBLES);
      const route = pick(ROUTES);
      story.push(`${number}: ${trouble} (${route})`);
      const only = (act: () => void) => (asked: { route: string }) => {
        if (asked.route.endsWith(route)) act();
      };
      if (trouble === 'it never comes') server.arriving = only(cutTheLine);
      if (trouble === 'its answer is lost') server.leaving = only(cutTheLine);
      if (trouble === 'it takes too long') {
        server.arriving = only(() => void clock.pass(FRESH_MS + SECOND, settle));
      }
      if (trouble === 'the action is refused') server.refusal = [409, saying('not_now')];
      if (trouble === 'the server breaks') server.refusal = [500, saying('internal')];
      if (trouble === 'it breaks when all is done') {
        server.instead = (asked) =>
          asked.route.endsWith(route) ? [500, saying('internal')] : null;
      }
      if (trouble === 'the server has lost the secret') server.secrets.clear();
      if (trouble === 'the server has another secret') {
        server.secrets.set('anna', Buffer.alloc(32, press).toString('base64'));
      }
      if (trouble === 'a new sign-in') await signIn(app);
      try {
        if (await action.needsUnlock()) {
          if (trouble !== 'the question is closed') {
            app.unlock();
            unlockedAt = clock.elapsed();
            met.unlocks += 1;
          }
        } else {
          // Nobody is asked again only for so long after an unlock that was made for this action.
          expect(clock.elapsed() - unlockedAt).toBeLessThan(FRESH_MS);
        }
        await action.send();
        answered = true;
        met.answers += 1;
      } catch (error) {
        if (error instanceof NotUnlocked) met.locked += 1;
        else if (error instanceof NoAnswer) met.lost += 1;
        else if (error instanceof ServerError) met.refused += 1;
        else if (error instanceof SignInFirst) {
          met.signIns += 1;
          well();
          await signIn(app);
        } else throw error;
        // A refusal of its own says that it was not done, and then it is not.
        if (error instanceof ServerError && error.code === 'not_now') expect(doneBefore()).toBe(0);
      }
      well();
      expect(doneBefore()).toBeLessThanOrEqual(1);
      if (doneBefore() === 1 && !answered) met.twice += 1;
      await clock.pass(pick([0, 1, 30, 130, 700]) * SECOND, settle);
      if (press > PRESSES + 3) throw new Error(`Never done: ${story.join(', ')}`);
    }
    expect({ story, times: doneBefore() }).toEqual({ story, times: 1 });
    // An hour has room for twenty challenges.
    await clock.pass(3600 * SECOND, settle);
  }
}

describe('whatever is lost on the way, in any order', () => {
  it.each(Array.from({ length: WALKS / 10 }, (_, at) => at * 10 + 1))(
    'each risky action is done once, and none without an unlock: walks %s and the nine after it',
    async (first) => {
      for (let seed = first; seed < first + 10; seed += 1) await walk(seed);
    },
  );

  it('the walks have come by all of it', () => {
    expect(Object.entries(met).filter(([, times]) => times < WALKS / 2)).toEqual([]);
  });
});
