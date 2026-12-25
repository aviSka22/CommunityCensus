/** @jest-environment node */
import { rowsOf, saveAny } from '@/services/record-store/testing';

import type { CheckinAnswer } from './answer-part';
import { openToCheckIn } from './checkin-testing';
import type { FakeServer } from './testing';
import { ALL, DAY, instructionFor, markerFor, serverTime, statesOn } from './trim-testing';

/** What the answer brings beside the time, signed with a key of this server. */
type Says = (server: FakeServer) => Partial<CheckinAnswer>;

/**
 * Four households in the server's ledger, 1001 to 1004. It holds the third for a person to look at.
 * `before` is what the phone has heard before it sent them.
 */
async function openFour(before: Says = () => ({})) {
  const opened = await openToCheckIn();
  const { store, server, member } = opened;
  const hear = (says: Says, after = 0) =>
    opened.hear({ server_time: serverTime(after), ...says(server) }, server.keys);
  await hear(before);
  const ids: string[] = [];
  for (let at = 0; at < 4; at += 1) {
    ids.push((await saveAny(store)).recordId);
    await opened.send({ isSessionOver: at === 2 });
  }
  return {
    ...{ ...opened, ids, hear },
    states: async () => Object.values(await statesOn(member)),
    trimTimes: async () => (await rowsOf(member)).records.map((record) => record['trim_at']),
  };
}
const NEW = ['received', 'received', 'held', 'received'];
const SECURED = NEW.map(() => 'secured');
const marker =
  (upTo: number, more: Parameters<typeof markerFor>[2] = {}): Says =>
  ({ current }) => ({ secured: markerFor(current, upTo, more) });
const changed =
  (says: Says, change: object): Says =>
  (server) => ({ secured: { ...says(server).secured, ...change } as CheckinAnswer['secured'] });

interface Bad {
  /** Without this, it would be good. */
  readonly before?: Says;
  readonly bad: Says;
  /** What secures them all afterwards. */
  readonly good?: Says;
}
const secondEpoch: Says = ({ current }) => ({ resend: [instructionFor(current, 2, ALL)] });

describe('marker-checks', () => {
  it.each<[string, Bad]>([
    ['is not signed', { bad: changed(marker(ALL), { signature: undefined }) }],
    ['has an empty signature', { bad: changed(marker(ALL), { signature: '' }) }],
    [
      'is signed by nobody whom the phone knows',
      {
        bad: ({ current }) => ({
          secured: markerFor({ ...current, secret: new Uint8Array(32).fill(7) }, ALL),
        }),
      },
    ],
    [
      'names a key that is unknown',
      { bad: ({ current }) => ({ secured: markerFor({ ...current, id: '0'.repeat(16) }, ALL) }) },
    ],
    [
      'is of the epoch before',
      { before: secondEpoch, bad: marker(ALL), good: marker(ALL, { ledger_epoch: 2 }) },
    ],
    ['is of an epoch that nobody has told of', { bad: marker(ALL, { ledger_epoch: 2 }) }],
    [
      'has a lower number than the one before',
      { before: marker(ALL + 1), bad: marker(ALL), good: marker(ALL + 1) },
    ],
    ['stands in for a copy that is not there', { bad: marker(ALL, { source: 'standin' }) }],
    [
      'stands in for such a copy and says that it does not',
      { bad: changed(marker(ALL, { source: 'standin' }), { source: 'offsite' }) },
    ],
    ['was given another number', { bad: changed(marker(1000), { secured_up_to: ALL }) }],
    ['is not there', { bad: () => ({}) }],
    [
      'is something else',
      { bad: () => ({ secured: 'yes' as unknown as CheckinAnswer['secured'] }) },
    ],
  ])('a marker that %s secures nothing', async (_what, { before, bad, good = marker(ALL) }) => {
    const { member, hear, states, status } = await openFour(before);
    const then = await rowsOf(member);
    const known = await status();
    expect(await hear(bad, DAY)).toEqual([]);
    expect({ ...(await rowsOf(member)), status: then.status }).toEqual(then);
    const { secured_up_to: upTo, secured_epoch: epoch, ledger_epoch: ledger } = await status();
    expect([upTo, epoch, ledger]).toEqual([
      ...[known['secured_up_to'], known['secured_epoch'], known['ledger_epoch']],
    ]);
    // Nothing else held them back.
    expect(await states()).toEqual(NEW);
    expect(await hear(good, DAY)).toEqual(['records']);
    expect(await states()).toEqual(SECURED);
  });

  it('a marker that is signed with the spare key secures them', async () => {
    const { hear, states } = await openFour();
    await hear(({ spare }) => ({ secured: markerFor(spare, ALL) }));
    expect(await states()).toEqual(SECURED);
  });
});

describe('a good marker', () => {
  it('secures what stands at or below its number, and a household that is held too', async () => {
    const { hear, states, status } = await openFour();
    expect(await hear(marker(1000))).toEqual([]);
    expect(await states()).toEqual(NEW);
    expect(await hear(marker(1001))).toEqual(['records']);
    expect(await states()).toEqual(['secured', 'received', 'held', 'received']);
    await hear(marker(1003));
    expect(await states()).toEqual(['secured', 'secured', 'secured', 'received']);
    expect(await status()).toMatchObject({ secured_up_to: '1003', secured_epoch: '1' });
  });

  it('never secures what waits to be sent', async () => {
    const { store, hear, member } = await openFour();
    const { recordId } = await saveAny(store);
    await hear(marker(ALL));
    expect((await statesOn(member))[recordId]).toBe('saved');
  });

  it('says when each may go: a time that no later marker and no later answer changes', async () => {
    const { hear, trimTimes } = await openFour();
    await hear(marker(1002));
    const first = serverTime(7 * DAY);
    expect(await trimTimes()).toEqual([first, first, null, null]);
    await hear(marker(1004), 3 * DAY);
    const all = [first, first, serverTime(10 * DAY), serverTime(10 * DAY)];
    expect(await trimTimes()).toEqual(all);
    await hear(marker(ALL), 5 * DAY);
    expect(await trimTimes()).toEqual(all);
  });

  it.each([
    ['more', 30, 30],
    ['as many', 7, 7],
    ['fewer', 1, 7],
    ['none', 0, 7],
    // On the upload credential the server says nothing of it.
    ['nothing', undefined, 7],
  ])('waits at least 7 days, where the server says %s', async (_what, trim_days, days) => {
    const { hear, trimTimes } = await openFour();
    await hear((server) => ({ ...marker(ALL)(server), trim_days }));
    expect(new Set(await trimTimes())).toEqual(new Set([serverTime(days * DAY)]));
  });

  it('counts the days from its own signed time where the clock of the answer stands before that', async () => {
    const { hear, trimTimes } = await openFour();
    // The server came back with a clock of another year. The marker was signed at two that night.
    const published_at = '2027-03-08T02:00:00.000000Z';
    await hear((server) => ({
      ...marker(ALL, { published_at })(server),
      server_time: '1970-01-01T00:00:07.000000Z',
    }));
    expect(new Set(await trimTimes())).toEqual(new Set(['2027-03-15T02:00:00.000000Z']));
  });

  it.each([
    ['without decimals', '2027-03-08T06:12:49Z'],
    ['with another zone', '2027-03-08T06:12:49.120000+05:30'],
    ['of no such day', '2027-99-08T06:12:49.120000Z'],
    ['that is empty', ''],
  ])('is left aside with a time %s: nobody could say when', async (_what, server_time) => {
    const { hear, states, status } = await openFour();
    expect(await hear((server) => ({ ...marker(ALL)(server), server_time }))).toEqual([]);
    expect(await states()).toEqual(NEW);
    expect((await status())['secured_up_to']).toBeUndefined();
    await hear(marker(ALL));
    expect(await states()).toEqual(SECURED);
  });
});

describe('after a restore of the server', () => {
  it('secures by an older receipt what the restore has left, and not what it took', async () => {
    const { hear, states, trimTimes, status } = await openFour();
    // Both come in one answer: what stood above the floor waits to be sent, whatever the marker says.
    const says: Says = ({ current }) => ({
      resend: [instructionFor(current, 2, 1002)],
      secured: markerFor(current, ALL, { ledger_epoch: 2 }),
    });
    expect(await hear(says)).toEqual(['records', 'saved']);
    expect(await states()).toEqual(['secured', 'secured', 'saved', 'saved']);
    const due = serverTime(7 * DAY);
    expect(await trimTimes()).toEqual([due, due, null, null]);
    expect(await status()).toMatchObject({ secured_up_to: String(ALL), secured_epoch: '2' });
  });

  it('begins its count anew: a lower number of the new epoch counts', async () => {
    const { hear, states, status } = await openFour(marker(ALL));
    await hear(({ current }) => ({ resend: [instructionFor(current, 2, 1002)] }));
    expect(await states()).toEqual(['received', 'received', 'saved', 'saved']);
    // The marker of before the restore does not come back.
    expect(await hear(marker(ALL + 1))).toEqual([]);
    await hear(marker(1001, { ledger_epoch: 2 }));
    expect(await states()).toEqual(['secured', 'received', 'saved', 'saved']);
    expect(await status()).toMatchObject({ secured_up_to: '1001', secured_epoch: '2' });
  });
});
