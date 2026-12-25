/** @jest-environment node */
import { decide, type Noted, type UpdateStatus } from './decide';

const BUILD = 7;
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
/** Half past ten in the evening in India. */
const HEARD = Date.parse('2027-03-08T17:00:00Z');

const NOTHING: Noted = {
  min_collect_build: null,
  min_collect_now: null,
  min_heard_build: null,
  min_heard_at: null,
  server_time: null,
  latest_build: null,
  latest_version: null,
  update_told: null,
  update_dismissed: null,
};
const noted = (more: Partial<Noted>): Noted => ({ ...NOTHING, ...more });
const RAISED = noted({
  ...{ min_collect_build: '9', min_collect_now: 'false' },
  ...{ min_heard_build: '9', min_heard_at: new Date(HEARD).toISOString() },
});
const statusAt = (now: number, more: Partial<Noted> = {}): UpdateStatus =>
  decide({ ...RAISED, ...more }, BUILD, now).status;

describe('the lowest build for new households', () => {
  it.each([
    ['is not known', null],
    ['is empty', ''],
    ['is lower', '6'],
    ['is this one', '7'],
    ['is no number', 'seven'],
  ])('asks nothing where it %s', (_, min_collect_build) => {
    expect(decide(noted({ min_collect_build }), BUILD, HEARD)).toEqual({
      ...{ status: { kind: 'none' }, note: null },
    });
  });

  it('is noted with the time at which it is first heard, and stops nothing yet', () => {
    expect(decide(noted({ min_collect_build: '8' }), BUILD, HEARD)).toEqual({
      status: {
        ...{ kind: 'required', stopsOn: '2027-03-22', isStopped: false },
        ...{ told: 'required:8', isNew: true },
      },
      note: { min_heard_build: '8', min_heard_at: '2027-03-08T17:00:00.000Z' },
    });
  });

  it('is noted once', () => {
    expect(decide(RAISED, BUILD, HEARD + DAY_MS).note).toBeNull();
  });

  it.each([
    [0, false],
    [13, false],
    [14, true],
    [15, true],
    [400, true],
  ])('on day %i a new household is stopped: %s', (days, isStopped) => {
    expect(statusAt(HEARD + days * DAY_MS)).toMatchObject({ stopsOn: '2027-03-22', isStopped });
  });

  it('stops as the day in India begins that the member was told', () => {
    const midnight = Date.parse('2027-03-21T18:30:00Z');
    expect(statusAt(midnight - 1)).toMatchObject({ isStopped: false });
    expect(statusAt(midnight)).toMatchObject({ isStopped: true });
  });

  it('gives no days where older builds damage what they collect', () => {
    expect(statusAt(HEARD, { min_collect_now: 'true' })).toMatchObject({
      ...{ isStopped: true, told: 'stopped:9' },
    });
  });

  it('gives no new days when it rises again while they run', () => {
    const later = decide({ ...RAISED, min_collect_build: '12' }, BUILD, HEARD + 5 * DAY_MS);
    expect(later).toMatchObject({ status: { stopsOn: '2027-03-22' }, note: null });
  });

  it('gives new days to a build that had come over the first one', () => {
    const now = HEARD + 40 * DAY_MS;
    expect(decide({ ...RAISED, min_collect_build: '12' }, 10, now)).toMatchObject({
      status: { stopsOn: '2027-05-01', isStopped: false },
      note: { min_heard_build: '12', min_heard_at: new Date(now).toISOString() },
    });
  });

  it('forgets when it was heard once this build is new enough', () => {
    const isOver = {
      status: { kind: 'none' },
      note: { min_heard_build: null, min_heard_at: null },
    };
    expect(decide(RAISED, 9, HEARD)).toEqual(isOver);
    expect(decide({ ...RAISED, min_collect_build: '0' }, BUILD, HEARD)).toEqual(isOver);
  });

  it('counts from now where the clock was ahead when it was heard, or what was noted is no time', () => {
    const now = HEARD - 300 * DAY_MS;
    const min_heard_at = new Date(now).toISOString();
    expect(decide(RAISED, BUILD, now)).toMatchObject({
      ...{ status: { stopsOn: '2026-05-26', isStopped: false }, note: { min_heard_at } },
    });
    expect(decide({ ...RAISED, min_heard_at: 'soon' }, BUILD, HEARD).note).toMatchObject({
      min_heard_at: new Date(HEARD).toISOString(),
    });
  });

  it('counts from the time of the server where the clock was behind it when it was heard', () => {
    const server_time = new Date(HEARD).toISOString().replace('Z', '000Z');
    const minimum = noted({ min_collect_build: '9', server_time });
    const { status, note } = decide(minimum, BUILD, HEARD - 20 * DAY_MS);
    expect(status).toMatchObject({ stopsOn: '2027-03-22', isStopped: false });
    // Set right, the clock is 20 days on, and the member still has the days that were told.
    expect(decide({ ...minimum, ...note }, BUILD, HEARD + DAY_MS)).toMatchObject({
      ...{ status: { stopsOn: '2027-03-22', isStopped: false }, note: null },
    });
    // Nor does a clock that goes back give more days than there are.
    const later = new Date(HEARD + 15 * DAY_MS).toISOString().replace('Z', '000Z');
    const set = { ...minimum, ...note, server_time: later };
    expect(decide(set, BUILD, HEARD).status).toMatchObject({ isStopped: true });
  });

  it('is new until it is read, and new again on the day on which it stops', () => {
    expect(statusAt(HEARD, { update_told: 'required:9' })).toMatchObject({ isNew: false });
    expect(statusAt(HEARD, { update_told: 'required:8' })).toMatchObject({ isNew: true });
    const end = HEARD + 14 * DAY_MS;
    expect(statusAt(end, { update_told: 'required:9' })).toMatchObject({ isNew: true });
    expect(statusAt(end, { update_told: 'stopped:9' })).toMatchObject({ isNew: false });
  });
});

describe('the newest build in the store', () => {
  const available = (more: Partial<Noted>) => decide(noted(more), BUILD, HEARD).status;

  it('is told where it is above this one, until the member goes past it', () => {
    const latest = { latest_build: '8', latest_version: '1.4.0' };
    const said = { kind: 'available', build: 8, version: '1.4.0' };
    expect(available(latest)).toEqual({ ...said, isNew: true });
    expect(available({ ...latest, update_dismissed: '8' })).toEqual({ ...said, isNew: false });
    expect(available({ ...latest, update_dismissed: '7' })).toEqual({ ...said, isNew: true });
  });

  it.each([
    ['equal', '7'],
    ['older', '6'],
    ['not known', null],
    ['empty', ''],
  ])('is not told where it is %s', (_, latest_build) => {
    expect(available({ latest_build })).toEqual({ kind: 'none' });
  });

  it('gives way to a minimum that this build is below', () => {
    expect(statusAt(HEARD, { latest_build: '12' })).toMatchObject({ kind: 'required' });
  });
});

it('tells a build that does not know its own number nothing', () => {
  const all = { ...RAISED, latest_build: '12', min_heard_build: null, min_heard_at: null };
  expect(decide(all, 0, HEARD)).toEqual({ status: { kind: 'none' }, note: null });
});
