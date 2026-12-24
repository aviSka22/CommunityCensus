/** @jest-environment node */
import type { DraftLocation, LocationRule, Reading, YesOrNo } from '@/services/record-store/types';

import { finalLocation, look, savedLocation, TRY_SECONDS, type Fix, type Found } from './service';
import { FakeLocation, fixOf } from './testing';

const START = new Date('2027-03-08T05:46:03.900Z');
const SECOND = 1000;

beforeEach(() => {
  jest.useFakeTimers({ now: START });
});
afterEach(() => {
  jest.useRealTimers();
});

const wait = (seconds: number) => jest.advanceTimersByTimeAsync(seconds * SECOND);

/** One attempt, and everything that it told. */
function begin(phone = new FakeLocation(), held: Reading | null = null) {
  const told: Found[] = [];
  const stop = look({
    ...{ platform: phone, clock: { now: () => new Date() }, held },
    tell: (found) => void told.push(found),
  });
  return { phone, told, stop, last: () => told.at(-1) };
}
const reading = (accuracy_m: number, second = 3): Reading => ({
  ...{ lat_ud: 10_000_000, lon_ud: 70_000_000, accuracy_m },
  at: `2027-03-08T05:46:${String(second).padStart(2, '0')}Z`,
});

describe('one attempt', () => {
  it('keeps the best reading of a minute, and then listens no more', async () => {
    const { phone, told, last } = begin();
    await wait(0);
    expect(phone.wanted).toEqual(['isAllowed', 'watch']);
    for (const accuracy of [900, 64.2, 80, 65, 41, 300]) {
      await wait(2);
      phone.give(fixOf(accuracy));
    }
    expect(told).toEqual([
      { state: 'trying', reading: reading(900, 5) },
      // It is never said to be nearer than the phone says.
      { state: 'trying', reading: reading(65, 7) },
      { state: 'trying', reading: reading(41, 13) },
    ]);
    await wait(TRY_SECONDS - 12 - 0.001);
    expect(phone.listeners).toBe(1);
    expect(told).toHaveLength(3);

    await wait(0.001);
    expect(phone.listeners).toBe(0);
    expect(last()).toEqual({ state: 'found', reading: reading(41, 13) });
    phone.give(fixOf(5));
    await wait(5 * TRY_SECONDS);
    expect(told).toHaveLength(4);
    expect(phone.wanted).toHaveLength(2);
    expect(jest.getTimerCount()).toBe(0);
  });

  it('ends as soon as one is good enough, also before the phone says that it listens', async () => {
    for (const isAtOnce of [false, true]) {
      const phone = new FakeLocation();
      const { told } = begin(phone);
      if (isAtOnce) {
        const watch = phone.watch.bind(phone);
        phone.watch = async (onFix) => {
          onFix(fixOf(12));
          return watch(onFix);
        };
      }
      await wait(0);
      if (!isAtOnce) {
        phone.give(fixOf(20.1));
        phone.give(fixOf(20));
      }
      const accuracy_m = isAtOnce ? 12 : 20;
      expect(told.at(-1)).toMatchObject({ state: 'found', reading: { accuracy_m } });
      expect(phone.listeners).toBe(0);
      expect(jest.getTimerCount()).toBe(0);
    }
  });

  it('finds nothing where the phone gives nothing, or nothing that names a place', async () => {
    const { phone, told } = begin();
    await wait(1);
    const strange: Fix[] = [
      fixOf(null),
      fixOf(-1),
      fixOf(NaN),
      fixOf(Infinity),
      fixOf(100_000),
      fixOf(5, 91),
      fixOf(5, 10, -181),
      fixOf(5, NaN),
    ];
    strange.forEach((fix) => phone.give(fix));
    expect(told).toEqual([]);
    await wait(TRY_SECONDS);
    expect(told).toEqual([{ state: 'none', reading: null }]);
    expect(phone.listeners).toBe(0);
  });

  it('gives whole microdegrees on every side of the earth', async () => {
    for (const [latitude, longitude, lat_ud, lon_ud] of [
      [12.3456785, 76.6543214, 12_345_679, 76_654_321],
      [-33.0000004, -70.9999996, -33_000_000, -71_000_000],
      [90, -180, 90_000_000, -180_000_000],
    ] as const) {
      const { phone, last } = begin();
      await wait(0);
      phone.give(fixOf(0, latitude, longitude));
      expect(last()?.reading).toMatchObject({ lat_ud, lon_ud, accuracy_m: 0 });
    }
  });

  it('does not listen where the member does not allow it', async () => {
    const phone = new FakeLocation();
    phone.allows = false;
    const { told } = begin(phone);
    await wait(0);
    expect(told).toEqual([{ state: 'refused', reading: null }]);
    expect(phone.wanted).toEqual(['isAllowed']);
    expect(jest.getTimerCount()).toBe(0);
  });

  it('ends without a word of its own when the phone fails', async () => {
    for (const fault of ['isAllowed', 'watch'] as const) {
      const phone = new FakeLocation();
      const fails = () => Promise.reject(new Error('The phone has no location.'));
      Object.assign(phone, { [fault]: fails });
      const { told } = begin(phone);
      await wait(0);
      expect(told).toEqual([{ state: 'none', reading: null }]);
      expect(jest.getTimerCount()).toBe(0);
    }
  });
});

describe('when it is stopped', () => {
  it('listens no more at once, and tells nothing more', async () => {
    const { phone, told, stop } = begin();
    await wait(1);
    phone.give(fixOf(50));
    stop();
    expect(phone.listeners).toBe(0);
    expect(jest.getTimerCount()).toBe(0);
    phone.give(fixOf(5));
    stop();
    await wait(2 * TRY_SECONDS);
    expect(told).toEqual([{ state: 'trying', reading: reading(50, 4) }]);
  });

  it('counts no place that was still on its way: the next household may be open by then', async () => {
    const phone = new FakeLocation();
    const watch = phone.watch.bind(phone);
    let arrive: (fix: Fix) => void = () => undefined;
    phone.watch = (onFix) => {
      arrive = onFix;
      return watch(onFix);
    };
    const { told, stop } = begin(phone);
    await wait(1);
    arrive(fixOf(50));
    stop();
    arrive(fixOf(30));
    arrive(fixOf(5));
    expect(told).toEqual([{ state: 'trying', reading: reading(50, 4) }]);
  });

  it('says nothing of a phone that refuses or fails only then', async () => {
    const refusing = new FakeLocation();
    refusing.allows = false;
    const { told, stop } = begin(refusing);
    stop();
    await wait(TRY_SECONDS);
    expect(told).toEqual([]);

    const failing = new FakeLocation();
    let fail: (error: Error) => void = () => undefined;
    failing.ready = () => new Promise((_ready, reject) => (fail = reject));
    const another = begin(failing);
    await wait(1);
    another.stop();
    fail(new Error('The phone has no location.'));
    await wait(TRY_SECONDS);
    expect(another.told).toEqual([]);
  });

  it('leaves nobody listening where the phone was still getting ready', async () => {
    const phone = new FakeLocation();
    let isReady = () => undefined as void;
    phone.ready = () => new Promise((resolve) => (isReady = resolve));
    const { told, stop } = begin(phone);
    await wait(1);
    stop();
    isReady();
    await wait(1);
    expect(phone.wanted).toEqual(['isAllowed', 'watch']);
    expect(phone.listeners).toBe(0);
    expect(told).toEqual([]);
  });

  it('asks the phone for nothing where it was stopped before it began', async () => {
    const { phone, told, stop } = begin();
    stop();
    await wait(TRY_SECONDS);
    expect(phone.wanted).toEqual(['isAllowed']);
    expect(told).toEqual([]);
  });
});

describe('another attempt', () => {
  it('keeps what was found before until something better comes', async () => {
    const { phone, told } = begin(new FakeLocation(), reading(40));
    await wait(1);
    phone.give(fixOf(40));
    phone.give(fixOf(200));
    expect(told).toEqual([]);
    phone.give(fixOf(30));
    expect(told).toEqual([{ state: 'trying', reading: reading(30, 4) }]);
  });

  it('loses nothing where the phone gives nothing, fails or is not allowed any more', async () => {
    const silent = new FakeLocation();
    const refusing = new FakeLocation();
    refusing.allows = false;
    const broken = new FakeLocation();
    broken.watch = () => Promise.reject(new Error('The phone has no location.'));
    for (const phone of [silent, refusing, broken]) {
      const { told } = begin(phone, reading(40));
      await wait(TRY_SECONDS);
      expect(told).toEqual([{ state: 'found', reading: reading(40) }]);
    }
  });
});

describe('what the record says', () => {
  const looked = (more: Partial<DraftLocation> = {}): DraftLocation => ({
    ...{ rule: 'try', reading: null, state: 'none' },
    ...more,
  });
  const found = { reading: reading(17), state: 'found' } as const;

  it('is the reading, under Try and under Required', () => {
    for (const rule of ['try', 'required'] as const) {
      // One that was found while the phone still looks counts as much.
      for (const state of ['found', 'trying'] as const) {
        const location = looked({ rule, ...found, state });
        expect(finalLocation({ atHome: 'yes', location })).toEqual({
          location: reading(17),
          flags: [],
        });
      }
    }
  });

  it.each([
    ['no_reading', looked()],
    ['no_reading', looked({ state: 'trying' })],
    ['permission_refused', looked({ state: 'refused' })],
    ['rule_off', looked({ rule: 'off' })],
    // Of a rule that was changed to Off with the place nothing is kept.
    ['rule_off', looked({ rule: 'off', ...found })],
    // A draft from before there was a location, of which the phone never looked.
    ['no_reading', null],
    // Only a later app knows this rule. Nobody is kept from saving by it.
    ['no_reading', looked({ rule: 'one of later' as LocationRule })],
  ] as const)('is %s without a flag', (reason, location) => {
    expect(finalLocation({ atHome: 'yes', location })).toEqual({ location: { reason }, flags: [] });
  });

  it('is what the collector says under Required, with a flag, and nothing before that', () => {
    for (const state of ['none', 'refused', 'trying'] as const) {
      const location = looked({ rule: 'required', state });
      expect(finalLocation({ atHome: 'yes', location })).toBeNull();
      for (const why of ['no_signal_indoors', 'permission_refused', 'entered_later'] as const) {
        expect(finalLocation({ atHome: 'yes', location: { ...location, why } })).toEqual({
          location: { reason: why },
          flags: ['location_missing'],
        });
      }
    }
  });

  it('is the reading that came after the collector was asked', () => {
    const location = looked({ rule: 'required', why: 'no_signal_indoors', ...found });
    expect(finalLocation({ atHome: 'yes', location })).toEqual({
      location: reading(17),
      flags: [],
    });
  });

  it('is said again by a change of the household, whatever it was', () => {
    const reasons = ['no_signal_indoors', 'permission_refused', 'entered_later'] as const;
    const said: readonly (readonly [YesOrNo, DraftLocation | null])[] = [
      ['yes', looked(found)],
      ['yes', looked()],
      ['yes', looked({ state: 'refused' })],
      ['yes', looked({ rule: 'off' })],
      ['yes', null],
      ['no', null],
      ...reasons.map((why) => ['yes', looked({ rule: 'required', why })] as const),
    ];
    for (const [atHome, location] of said) {
      const before = finalLocation({ atHome, location })!;
      expect(finalLocation({ atHome, location: savedLocation(before) })).toEqual(before);
    }
  });

  it('is nothing of a family that is met somewhere else, whatever the draft holds', () => {
    for (const location of [null, looked({ rule: 'required' }), looked(found)]) {
      expect(finalLocation({ atHome: 'no', location })).toEqual({
        location: { reason: 'met_elsewhere' },
        flags: [],
      });
    }
  });
});
