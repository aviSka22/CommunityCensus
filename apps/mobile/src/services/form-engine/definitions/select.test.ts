/** @jest-environment node */
import type { StoredVersion } from '../understand';

import { versionForNewForm } from './select';

const NOW = new Date('2027-03-08T06:00:00Z');
const BEFORE = '2027-03-08T06:00:00Z';
const AFTER = '2027-03-08T06:00:01Z';

type Told = readonly [StoredVersion['status'], startsAt: string | null];
const published = (startsAt: string | null): Told => ['published', startsAt];
const WITHDRAWN: Told = ['withdrawn', BEFORE];
/** As it came with the app: when it started is not known. */
const OF_THE_APP = published(null);

/** What the phone holds: version 1, version 2 and so on. */
const chosen = (...told: readonly Told[]) => {
  const versions = told.map(([status, startsAt], at) => ({
    ...{ versionNo: at + 1, status, startsAt },
    // Which one is chosen does not depend on what is in it.
    definition: null,
  }));
  return versionForNewForm({ versions: () => versions.reverse() }, NOW)?.versionNo;
};

describe('the version for a new form', () => {
  it.each<[string, readonly Told[], number]>([
    ['the one of the app, on a phone that has asked for nothing yet', [OF_THE_APP], 1],
    ['the newest that has started', [OF_THE_APP, published(BEFORE), published(BEFORE)], 3],
    ['the one before, until the newest has started', [published(BEFORE), published(AFTER)], 1],
    [
      'one in testing at once, for it is given to testers alone',
      [OF_THE_APP, ['testing', null]],
      2,
    ],
    ['never a withdrawn one', [OF_THE_APP, published(BEFORE), WITHDRAWN], 2],
    ['the oldest, where every later one was withdrawn', [OF_THE_APP, WITHDRAWN, WITHDRAWN], 1],
    ['the oldest, on a phone whose clock is years behind', [published(AFTER), published(AFTER)], 1],
    ['the oldest, where all are withdrawn: a form always opens', [WITHDRAWN, WITHDRAWN], 1],
  ])('is %s', (_which, versions, expected) => expect(chosen(...versions)).toBe(expected));

  it('is asked of those alone that the caller can use', () => {
    const versions = [1, 2, 3].map((versionNo) => ({
      ...{ versionNo, status: 'published' as const, startsAt: BEFORE, definition: null },
    }));
    const isEven = (one: StoredVersion): one is StoredVersion => one.versionNo % 2 === 0;
    expect(versionForNewForm({ versions: () => versions }, NOW, isEven)?.versionNo).toBe(2);
    expect(versionForNewForm({ versions: () => [] }, NOW)).toBeUndefined();
  });
});
