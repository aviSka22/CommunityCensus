/** The flows about forms that nobody saves (S13). */
import { HOUSEHOLDS, mustHold, storedNow, TEXTS, type Check } from './check.ts';
import { refusedAfterAll, refusedAtOnce, withTheMarker } from './drafts.ts';
import { withApp } from './phone.ts';
import type { Tally } from './said.ts';

const searchedNow = (appId: string) => withApp(appId, (app) => app.searched());

/** The village in which one more did not agree. Throws where it is not one more, in one village. */
function countedIn(before: Tally, now: Tally): string {
  const more = [...new Set([...before.keys(), ...now.keys()])]
    .map((village) => ({ village, by: (now.get(village) ?? 0) - (before.get(village) ?? 0) }))
    .filter(({ by }) => by !== 0);
  const [one, ...others] = more;
  if (one?.by === 1 && others.length === 0) return one.village;
  const said = more.map(({ village, by }) => `${by} in ${village}`).join(', ');
  throw new Error(`counted as not agreeing: ${said || 'nobody'}`);
}

/** No at once, and No when a name and a number stand in the form already. */
export const decline: Check = async ({ appId, maestro }) => {
  const [one] = HOUSEHOLDS;
  if (one === undefined) throw new Error('no household');
  const { village_id: village } = one.place;
  const before = await storedNow(appId);
  const { records } = before;
  // Where nothing was saved yet the phone knows no village, and one is chosen.
  maestro(refusedAtOnce(one, records));
  const first = await storedNow(appId);
  mustHold(records, first);
  countedIn(before.declined, first.declined);

  maestro(withTheMarker(one, TEXTS));
  const typed = await searchedNow(appId);
  if (typed === 0) throw new Error('the search does not find what was typed');
  maestro(refusedAfterAll(one));
  const left = await searchedNow(appId);
  if (left !== 0) throw new Error(`what was typed still stands in ${left} places`);
  const second = await storedNow(appId);
  mustHold(records, second);
  const counted = countedIn(first.declined, second.declined);
  if (counted !== village) throw new Error(`counted in ${counted}, not in ${village}`);
  return [
    `nothing stored, ${records} held before and after, also where a name and a number were typed`,
    `before the No: the words stood in ${typed} places of the database, and then in none; one more`,
    `was counted in the village each time`,
  ].join(' ');
};
