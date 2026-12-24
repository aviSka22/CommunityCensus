/** @jest-environment node */
import { appOn, HALF_THERE, THERE, villageAt } from '@/services/collection/testing';
import type { Page } from '@/services/collection';
import { PhoneFolder } from '@/storage/node/phone';

import { shortHash } from '../hash';

import { fillForm, givenFamily } from './fill-form';
import { everythingIn, standingOf } from './standing';

describe('a short hash', () => {
  it('is the same for the same text, and another one for every other', () => {
    const texts = Array.from({ length: 50_000 }, (_one, at) => `ಸಿ. ನಾಗರಾಜ ${at}`);
    const hashes = texts.map(shortHash);
    expect(new Set(hashes).size).toBe(texts.length);
    expect(texts.map(shortHash)).toEqual(hashes);
    expect(hashes.every((one) => /^[0-9a-f]{16}$/.test(one))).toBe(true);
    // One letter, wherever it stands and whatever it is.
    const long = 'a'.repeat(3000);
    const changed = [0, 1, 1500, 2999].map((at) => `${long.slice(0, at)}b${long.slice(at + 1)}`);
    expect(new Set([long, ...changed, `${long}a`, '', 'ab', 'ba'].map(shortHash)).size).toBe(9);
    // The first letter of four scripts of India. Their codes differ only in the upper half.
    expect(new Set(['অ', 'અ', 'அ', 'ಅ'].map(shortHash)).size).toBe(4);
  });
});

describe('where a form stands', () => {
  const five = givenFamily('family-of-five')!;
  const words = (line: string) => line.split(' ');
  /** An app whose list of places has the village of the family, and another one. */
  async function started(phone: PhoneFolder) {
    const app = await appOn(phone);
    app.world.villages = [villageAt(five.place, 3), THERE];
    return app;
  }

  /** Fills the form, gives one answer another value, and says where it opened again after each. */
  async function reopened(until: Page, at: string | undefined, act: (app: App) => unknown) {
    const phone = new PhoneFolder();
    const { flow, places } = await started(phone);
    expect(await fillForm(flow, places, five, { until, at })).toBe('filled');
    const given = everythingIn(flow.state());
    const again = async () => {
      const app = await started(phone);
      const [draft] = await app.store.listDrafts();
      await app.flow.resume(draft?.recordId ?? '');
      return app;
    };
    const before = await again();
    const stood = words(standingOf(before.flow.state()));
    // The app that ended had all of this too, though it kept it in another order.
    expect(stood[3]).toBe(given);
    await act(before);
    await before.flow.tryAgain();
    const now = everythingIn(before.flow.state());
    const after = words(standingOf((await again()).flow.state()));
    expect(after[3]).toBe(now);
    return { stood, after };
  }
  type App = Awaited<ReturnType<typeof appOn>>;
  const answer = (code: string, value: string) => (app: App) => app.flow.answer(code, value);
  const lastPerson = ({ flow }: App) => flow.state().persons.at(-1)?.id ?? null;

  it.each<[Page, string | undefined, readonly [string, string], (app: App) => unknown]>([
    ['consent', 'consent_contact', ['consent_contact', '-'], answer('consent_contact', 'no')],
    ['place', undefined, ['place', '-'], ({ flow }) => flow.choosePlace(THERE)],
    // On the way to another village there is none yet.
    ['place', undefined, ['place', '-'], ({ flow }) => flow.choosePlace(HALF_THERE)],
    ['household', 'mobile', ['mobile', '-'], answer('mobile', '0912345678')],
    [
      'members',
      'marital_status',
      ['marital_status', '5'],
      (app) => app.flow.answer('marital_status', 'married', lastPerson(app)),
    ],
    [
      'review',
      'ration_card',
      ['ration_card', '-'],
      ({ flow }) => {
        flow.change('household', 'ration_card');
        flow.answer('ration_card', 'apl');
      },
    ],
  ])(
    'on %s is told with its question, and which hash changes with the answer to it',
    async (page, at, question, act) => {
      const { stood, after } = await reopened(page, at, act);
      expect(stood.slice(0, 3)).toEqual([page, ...question]);
      expect(after.slice(0, 3)).toEqual(stood.slice(0, 3));
      expect(after[3]).not.toBe(stood[3]);
      expect(after[4]).toBe(stood[4]);
    },
  );

  it('has another hash of the others when anything else was changed too', async () => {
    const changes: readonly ((app: App) => unknown)[] = [
      ({ flow }) => flow.answer('land', 'none'),
      ({ flow }) => flow.choosePlace(THERE),
      ({ flow }) => flow.choosePlace(HALF_THERE),
      ({ flow }) => flow.meetAt('no'),
      (app) => app.flow.answer('work', 'home', lastPerson(app)),
      ({ flow }) => flow.answer('marital_status', 'widowed', flow.state().persons[0]?.id ?? null),
      ({ flow }) => flow.addPerson(),
    ];
    for (const change of changes) {
      const { stood, after } = await reopened('members', 'marital_status', async (app) => {
        await change(app);
        app.flow.answer('marital_status', 'married', lastPerson(app));
      });
      expect([after[3], after[4]]).not.toContain(stood[3]);
      expect(after[4]).not.toBe(stood[4]);
    }
  });
});
