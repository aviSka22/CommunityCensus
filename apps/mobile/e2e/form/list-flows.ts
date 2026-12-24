/** The flows of the list of unfinished households (S13). Each of them leaves none behind. */
import {
  HOUSEHOLDS,
  mustHold,
  mustStand,
  storedNow,
  TEXTS,
  type Check,
  type Unfinished,
} from './check.ts';
import {
  allDiscarded,
  askedAndKept,
  lastDiscarded,
  leftByMaestro,
  listedAndBegun,
  newerDiscarded,
  oldestResumed,
  TWO_LEFT,
} from './drafts.ts';
import { closeApp, withApp } from './phone.ts';

const [OLDER, NEWER] = HOUSEHOLDS;

/** On a phone without an unfinished form two are left so. Gives them and the households it holds. */
async function twoLeft(appId: string) {
  const before = await storedNow(appId);
  const { records } = before;
  mustHold(records, before);
  const { unfinished } = await withApp(appId, async (app) => {
    for (const { household, ...left } of TWO_LEFT) {
      closeApp(appId);
      await app.fill(household, 'filled', { ...left, beside: 'yes' });
    }
    return app.stored();
  });
  return { records, two: [...unfinished] as readonly Unfinished[] };
}

/** The list of the unfinished households, a new one beside them, and one of them opened again. */
export const resumeOrNew: Check = async ({ appId, maestro }) => {
  const { records, two } = await twoLeft(appId);
  maestro(listedAndBegun(OLDER, NEWER));
  const begun = await storedNow(appId);
  const three = [...[...begun.unfinished].slice(0, 1), ...two];
  mustStand(three, begun);
  maestro(oldestResumed(OLDER, NEWER));
  mustStand(three, await storedNow(appId));
  maestro(allDiscarded(OLDER, NEWER, TEXTS));
  mustHold(records, await storedNow(appId));
  return [
    `both of two unfinished households stood in the list by their names, the newer one first;`,
    `Start new began a third one beside them; Resume opened the oldest at its question, and all`,
    `three were as before; then each was discarded, and ${records} are held as before`,
  ].join(' ');
};

/** The question before one is discarded. An iPhone tells what it holds only on its screens. */
export const discard: Check = async ({ appId, iphone, maestro }) => {
  const kept = askedAndKept(OLDER, NEWER);
  const [one, last] = [newerDiscarded(OLDER, NEWER), lastDiscarded(OLDER)];
  if (iphone === null) {
    const { records, two } = await twoLeft(appId);
    maestro(kept);
    mustStand(two, await storedNow(appId));
    maestro(one);
    mustStand(two.slice(1), await storedNow(appId));
    maestro(last);
    mustHold(records, await storedNow(appId));
  } else maestro([...leftByMaestro(), ...kept, ...one, ...last]);
  const seen = iphone === null ? 'in the list and in the store' : 'in the list';
  return [
    `the question named the family each time; ${seen} Keep left both households as they were, and`,
    `Discard took the one that was named and left the other; after the last one a new form opened,`,
    `and nothing of it was left either`,
  ].join(' ');
};
