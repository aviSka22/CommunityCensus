/**
 * What `tools/phone/location-flows` does on an emulator, line by line and with the same values, on
 * the whole app: its pages, its form, its store. The phone's own question, its list of who has asked
 * where it is, and its network are played.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { act } from '@testing-library/react-native';

import { ANNA, BELA, Phone, sentCode, signedIn } from '@/dev/phone';
import { choose } from '@/dev/render';
import { checkinsOf, loadPages, running, signInOn } from '@/dev/whole-app';
import { contentOf } from '@/services/collection/testing';
import { FakeForms } from '@/services/form-engine/definitions/testing';
import { STATE_ID } from '@/services/location/rule';
import type { LocationRule, RecordContent } from '@/services/record-store/types';
import { FakeServer } from '@/services/sync/testing';

import { twentyIn } from '../form/given';
import { phoneWithTheApp } from '../on-the-app';
import { playerOn } from '../player';

const mockWhole = () => jest.requireActual<typeof import('@/dev/whole-app')>('@/dev/whole-app');
jest.mock('@/services/auth', () => mockWhole().auth);
jest.mock('@/services/local-store', () => mockWhole().localStore);
jest.mock('@/services/collection/app-form', () => mockWhole().appForm);
jest.mock('@/services/places/app-places', () => mockWhole().appPlaces);
jest.mock('@/services/sending', () => mockWhole().sending);
jest.mock('expo-network', () => mockWhole().network);
// What needs a phone. The other lines of the self-check screen are the real ones.
jest.mock('@/dev/self-check/toolchain/phone-parts', () => ({ phoneParts: {} }));
jest.mock('@/dev/self-check/toolchain/checks', () => ({
  ...jest.requireActual<object>('@/dev/self-check/toolchain/checks'),
  runToolchainChecks: () => Promise.resolve([{ id: 'cipher', label: '', detail: '', ok: true }]),
}));

const ROOT = path.join(__dirname, '../../../..');
const TWENTY = twentyIn(ROOT);
const MYSURU = '53c25e59-f5f2-4956-a4f0-da0a3cbfbb43';
const [ANNA_ID, BELA_ID] = [
  '5f0c9b52-8a6b-4f3e-9d0f-2f6f3f0a1b01',
  '0d7c1a34-3f0e-4c0b-9a56-7b1f5f1f9c02',
];
const COUNTED = {
  ...{ counted: true, taluk_id: 'a41a2361-0cc3-4b39-a769-76466f90cf15', checks_left: 39 },
  ...{ taluk_name_kn: 'ಮೈಸೂರು', taluk_name_en: 'Mysuru', date: '2026-12-23' },
};

/** What the emulator's own receivers say, in the sea as well. */
const ITS_OWN = { latitude: 12, longitude: 71, accuracy: 5 };

loadPages('(dev)/_layout.tsx', '(dev)/self-check.tsx', '(dev)/fill.tsx', '(dev)/gallery/index.tsx');
beforeEach(() => void jest.spyOn(console, 'info').mockImplementation(() => undefined));

type Line = readonly string[];
/** The words of a line of the shell. What stands in quotes is one of them. */
const wordsOf = (line: string): Line =>
  [...line.matchAll(/"([^"]*)"|(\S+)/g)].map(([, quoted, word]) => quoted ?? word ?? '');
/** From the first flow on that begins as a signed-in member. What is indented is another matter. */
function linesOfTheTool(): readonly Line[] {
  const text = readFileSync(path.join(ROOT, 'tools/phone/location-flows'), 'utf8');
  const [, after = ''] = text.split('\nsign_in 1\n');
  return after.split('\n').map(wordsOf);
}

/** A phone that has never asked for its location, the server it knows, and what the tool says to both. */
async function begin() {
  choose({ language: 'en', languageChosen: 'yes' });
  const phone = new Phone();
  phone.location.isAsked = false;
  await signInOn(phone, ANNA_ID, ANNA, { device_id: ANNA_ID });
  const [forms, census] = [new FakeForms(), new FakeServer()];
  for (const id of [ANNA_ID, BELA_ID]) {
    forms.sessions.set(`cca_${id}`, id);
    census.sessions.set(`cca_${id}`, id);
  }
  forms.setRule(STATE_ID, 'try');
  phone.reference.forms = forms;
  census.checkIn = checkinsOf(phone).answer;
  phone.census = census;
  const pictures: string[] = [];
  const play = playerOn(phoneWithTheApp(phone, pictures, 'Android', census.keys));
  let isSwitchedOn = true;
  /** A place that a flow sets is gone when it has ended. */
  const flow = (name = '', given: Line = []) => {
    phone.location.here = isSwitchedOn ? ITS_OWN : null;
    return play(path.join(__dirname, '..', name), {
      APP_ID: 'org.example.app',
      ...Object.fromEntries(given.map((one) => one.split(/=(.*)/s).slice(0, 2))),
    });
  };
  const asked = () => phone.location.wanted.filter((one) => one === 'watch').length;

  async function follow([command = '', ...words]: Line): Promise<void> {
    const [first = '', ...others] = words;
    if (command === 'flow') await flow(first, others);
    if (command === 'sign_in') {
      phone.replies = [sentCode, signedIn(BELA_ID, { device_id: BELA_ID }), COUNTED];
      await flow('parts/ask-for-code.yaml', [`MOBILE=${BELA}`]);
      await flow('parts/enter-code.yaml', ['CODE=123456']);
    }
    // A district without a row of its own any more has that of the state.
    if (command === 'rules') {
      forms.setRule(STATE_ID, first as LocationRule);
      forms.setRule(MYSURU, (others[0] ?? first) as LocationRule);
    }
    if (command === 'location_switch') isSwitchedOn = first === 'true';
    if (command === 'sleep') await act(() => jest.advanceTimersByTimeAsync(300_000));
    if (command === 'asked_during' || command === 'not_asked_during') {
      const before = asked();
      await follow(others);
      expect([first, asked() > before]).toEqual([first, command === 'asked_during']);
    }
  }
  return { phone, census, forms, pictures, follow };
}

it('the location under each rule, and a family that is counted already', async () => {
  const { phone, census, pictures, follow } = await begin();
  const done: string[] = [];
  /** Every household of the first member, the oldest first. */
  let saved: readonly RecordContent[] = [];
  for (const line of linesOfTheTool()) {
    await follow(line);
    done.push(line[0] ?? '');
    if (line.includes('duplicates/sent.yaml')) {
      const store = running.store.records();
      if (store === null) throw new Error('Nobody is signed in.');
      const records = [...(await store.listRecords())].reverse();
      saved = await Promise.all(records.map(({ id }) => contentOf(store, id)));
      expect(await store.countWaiting()).toBe(0);
    }
  }
  expect(done.filter((command) => command === 'flow')).toHaveLength(11);
  expect(done.filter((command) => command === 'asked_during')).toHaveLength(1);
  expect(done.filter((command) => command === 'not_asked_during')).toHaveLength(3);

  // Once on this phone, for both members.
  expect(phone.location.wanted.filter((one) => one === 'ask')).toHaveLength(1);
  expect(pictures).toEqual([
    ...['why-location', 'location-found', 'location-required'],
    ...['duplicate-on-phone', 'already-counted'],
  ]);

  const [refused, reading, itsOwn, nothing] = [
    { reason: 'permission_refused' },
    { lat_ud: 10_000_000, lon_ud: 70_000_000, accuracy_m: 1 },
    { lat_ud: 12_000_000, lon_ud: 71_000_000, accuracy_m: 5 },
    { reason: 'no_reading' },
  ];
  const expected: readonly (readonly [family: number, location: object, ...flags: string[]])[] = [
    [0, refused],
    [1, refused],
    [2, refused],
    [5, reading],
    [13, itsOwn],
    [7, nothing],
    [8, { reason: 'no_signal_indoors' }, 'location_missing'],
    [9, nothing],
    [3, { reason: 'met_elsewhere' }],
    [10, { reason: 'rule_off' }],
    [0, { reason: 'rule_off' }, 'mobile_on_phone'],
  ];
  expect(saved).toHaveLength(expected.length);
  expected.forEach(([family, location, ...flags], at) => {
    const { answers, at_home, place } = TWENTY[family] ?? TWENTY[0];
    const { mobile, head_name } = answers;
    expect(saved[at]).toMatchObject({ answers: { mobile, head_name }, at_home, location, flags });
    expect(saved[at]?.place.district_id === place.district_id).toBe(family !== 9);
  });
  // The server has the same bytes, and has heard of nobody else.
  const sent = [...census.stored.values()].map(({ bytes }) => JSON.parse(String(bytes)) as object);
  expect(sent).toHaveLength(saved.length);
  expect(sent).toEqual(expect.arrayContaining([...saved]));

  // The number is in the body of the question alone, and asked for once by each member.
  const asked = phone.sent.filter(({ route }) => route === '/v1/households/already-counted');
  const { mobile } = TWENTY[0].answers;
  expect(asked.at(-1)?.body).toEqual({ check_id: asked.at(-1)?.repeatKey, mobile });
  expect(phone.sent.map(({ route }) => route).join()).not.toContain(`${mobile}`);
}, 300_000);
