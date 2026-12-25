/** @jest-environment node */
import type { Trigger } from './events';
import { createMoments } from './moments';

const NOON = Date.parse('2027-03-08T06:30:00Z');
const MINUTE = 60_000;
const ago = (minutes: number) => new Date(NOON - minutes * MINUTE).toISOString();

describe('the app that is opened', () => {
  it.each<[string, string | undefined, boolean]>([
    ['after two minutes', ago(2), false],
    ['just under five minutes', ago(4.99), false],
    ['after five minutes', ago(5), true],
    ['after a night', ago(600), true],
    ['for the first time', undefined, true],
    ['after its clock went back', ago(-60), true],
    ['after something that is no time', 'yesterday', true],
  ])('%s asks for a check-in: %s, %s', (_what, leftAt, isDue) => {
    const moments = createMoments(() => NOON, leftAt);
    moments.heard('opened');
    expect(moments.due()).toBe(isDue ? 'opened' : null);
  });

  it('asks once for each time that its member comes back', () => {
    let now = NOON;
    const moments = createMoments(() => now, ago(60));
    moments.heard('opened');
    expect(moments.take()).toBe('opened');
    // A sign-in, or a network that is back, is no coming back.
    moments.heard('opened');
    expect(moments.due()).toBeNull();
    moments.left(new Date(now).toISOString());
    now += 2 * MINUTE;
    moments.heard('opened');
    expect(moments.due()).toBeNull();
    // Those two minutes are over. What counts is the next time away.
    now += 10 * MINUTE;
    moments.heard('opened');
    expect(moments.due()).toBeNull();
    moments.left(new Date(now).toISOString());
    now += 6 * MINUTE;
    moments.heard('opened');
    expect(moments.due()).toBe('opened');
  });
});

it.each<[Trigger, boolean]>([
  ['sync_now', true],
  ['push', true],
  ['saved', false],
  ['network', false],
  ['timer', false],
  ['background', false],
])('%s asks for a check-in by itself: %s', (trigger, isDue) => {
  const moments = createMoments(() => NOON, ago(1));
  moments.heard(trigger);
  expect(moments.due()).toBe(isDue ? trigger : null);
});

it('one check-in does for every moment before it, and one that is taken is not due any more', () => {
  const moments = createMoments(() => NOON, undefined);
  moments.heard('opened');
  moments.heard('sync_now');
  expect(moments.take()).toBe('opened');
  expect(moments.due()).toBeNull();
  expect(moments.take()).toBeNull();
});

it('a newer ledger stands in the place of the others: it is a moment for everybody here', () => {
  const moments = createMoments(() => NOON, undefined);
  moments.heard('opened');
  moments.newerLedger();
  moments.heard('sync_now');
  moments.comeDaily(undefined);
  expect(moments.take()).toBe('newer_epoch');
  expect(moments.due()).toBeNull();
});

describe('from the background', () => {
  it.each<[string, string | undefined, boolean]>([
    ['there was none yet', undefined, true],
    ['the last one was yesterday', '2027-03-07T18:29:59Z', true],
    // Half past six in the evening by UTC is midnight in India.
    ['the last one was just after midnight in India', '2027-03-07T18:30:00Z', false],
    ['the last one was an hour ago', ago(60), false],
  ])('one is due where %s', (_what, last, isDue) => {
    const moments = createMoments(() => NOON, ago(1));
    moments.comeDaily(last);
    expect(moments.due()).toBe(isDue ? 'daily' : null);
  });
});
