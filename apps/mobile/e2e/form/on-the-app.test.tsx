/**
 * The flows of the form, step by step from the files that Maestro runs, on the whole app: its
 * pages, its form, its store. What only a phone can say is left to the phone: how long it takes,
 * and what a small screen shows after how much scrolling.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { screen } from '@testing-library/react-native';

import { ANNA, Phone } from '@/dev/phone';
import { choose } from '@/dev/render';
import { censusFor, listOfApp, loadPages, running, signInOn } from '@/dev/whole-app';
import { NoAnswer } from '@/network/errors';
import { contentOf } from '@/services/collection/testing';
import { FakeForms } from '@/services/form-engine/definitions/testing';
import { FakePlaces } from '@/services/places/testing';
import type { RecordContent } from '@/services/record-store/types';

import { phoneWithTheApp } from '../on-the-app';
import { playerOn, type Env } from '../player';

import {
  allDiscarded,
  askedAndKept,
  lastDiscarded,
  leftByMaestro,
  listedAndBegun,
  newerDiscarded,
  oldestResumed,
  refusedAfterAll,
  refusedAtOnce,
  withTheMarker,
} from './drafts';
import { checksOnScreen, enrol, PASSED_IN_SIXTEEN } from './enrol';
import { familyIn, fiveIn, householdIn, textsIn, twentyIn } from './given';
import { agree, flow, throughTheForm, type Flow, type Household } from './household';
import { ELSEWHERE, placeStep } from './place-step';
import { stepsOf, type AtStep, type Hand } from './steps';

const mockWhole = () => jest.requireActual<typeof import('@/dev/whole-app')>('@/dev/whole-app');
jest.mock('@/services/auth', () => mockWhole().auth);
jest.mock('@/services/local-store', () => mockWhole().localStore);
jest.mock('@/services/collection/app-form', () => mockWhole().appForm);
jest.mock('@/services/places/app-places', () => mockWhole().appPlaces);
jest.mock('@/services/sending', () => mockWhole().sending);
jest.mock('expo-network', () => mockWhole().network);
jest.mock('@/dev/form-preview/form-files');
// What needs a phone. The other lines of the self-check screen are the real ones.
jest.mock('@/dev/self-check/toolchain/phone-parts', () => mockWhole().phoneParts);
jest.mock('@/dev/self-check/toolchain/checks', () => ({
  ...jest.requireActual<object>('@/dev/self-check/toolchain/checks'),
  runToolchainChecks: () => Promise.resolve([{ id: 'cipher', label: '', detail: '', ok: true }]),
}));

const ROOT = path.join(__dirname, '../../../..');
const TEXTS = textsIn(ROOT);
const TWENTY = twentyIn(ROOT);
const [ONE, TWO] = TWENTY;
const ANNA_ID = '5f0c9b52-8a6b-4f3e-9d0f-2f6f3f0a1b01';
const offline = { isOffline: true } as const;

loadPages(
  ...['_layout', 'self-check', 'fill', 'reopen', 'capture', 'server', 'gallery/index'].map(
    (page) => `(dev)/${page}.tsx`,
  ),
);

// The self-check screen tells the log too.
beforeEach(() => void jest.spyOn(console, 'info').mockImplementation(() => undefined));

/** A phone on which Anna has signed in, and what plays the flows on it. */
async function begin(phone = new Phone(), platform: 'Android' | 'iOS' = 'Android') {
  choose({ language: 'en', languageChosen: 'yes' });
  await signInOn(phone, ANNA_ID, ANNA, { device_id: ANNA_ID });
  const pictures: string[] = [];
  const played = phoneWithTheApp(phone, pictures, platform);
  const play = playerOn(played);
  const run = async (flows: readonly Flow[], given: Env = {}) => {
    for (const { file, env } of flows) {
      await play(path.join(__dirname, file), { APP_ID: 'org.example.app', ...given, ...env });
    }
  };
  /** Every household on the phone, the oldest first. */
  async function saved(): Promise<readonly RecordContent[]> {
    const store = running.store.records();
    if (store === null) throw new Error('Nobody is signed in.');
    expect(await store.listDrafts()).toEqual([]);
    const records = [...(await store.listRecords())].reverse();
    return Promise.all(records.map(({ id }) => contentOf(store, id)));
  }
  return { played, run, saved, pictures };
}

/** Everything that the fixture says, and nothing that it does not say. */
function mustSay(content: RecordContent | undefined, household: Household) {
  const { answers, people, place, at_home, respondent = 1 } = household;
  const given = (what: object) =>
    Object.fromEntries(Object.entries(what).filter(([, value]) => value !== null));
  expect(content).toMatchObject({ place, at_home });
  const persons = content?.persons ?? [];
  expect(given(content?.answers ?? {})).toEqual(
    given({ ...answers, respondent: persons[respondent - 1]?.id }),
  );
  const known = { name: answers['head_name'], relation: 'head' };
  expect(persons.map((person) => given(person.answers))).toEqual(
    people.map((card, at) => ({ lives_where: 'here', ...(at === 0 ? known : {}), ...card })),
  );
}

it('enter households one after another, each as its fixture says', async () => {
  const phone = new Phone();
  phone.location.isAsked = false;
  const { played, run, saved, pictures } = await begin(phone);
  played.airplane(true);
  // The first form of a phone is the only one that says why the app asks for the location.
  await run([flow('first-form')]);
  expect(pictures.splice(0)).toEqual(['why-location']);
  const moved = {
    ...TWO,
    place: { ...ONE.place, village_id: TWENTY.at(-1)?.place.village_id ?? '' },
  };
  await run([
    flow('offline'),
    ...throughTheForm(ONE, undefined, 1, TEXTS),
    ...throughTheForm(moved, ONE.place, 2, TEXTS),
  ]);
  const [first, second] = await saved();
  mustSay(first, ONE);
  mustSay(second, moved);
  await run([flow('holds', { COUNT: '2' }), ...refusedAtOnce(ONE, 2, TEXTS)]);
  expect(await saved()).toHaveLength(2);
}, 120_000);

it.each([
  ['kn', 'family-of-five', 'Android'],
  ['en', 'family-of-five-en', 'iOS'],
] as const)(
  'enrol a family of five in %s (%s, %s), with a look at every preset',
  async (language, name, platform) => {
    const { played, run, saved, pictures } = await begin(new Phone(), platform);
    // The iPhone simulator has no aeroplane mode. Only the server is away there.
    const isOffline = platform === 'Android';
    played.airplane(isOffline);
    const five = familyIn(ROOT, name);
    await run(enrol(five, 1, { language, isOffline }, TEXTS));
    const [content, ...others] = await saved();
    expect(others).toEqual([]);
    mustSay(content, five);
    expect(content).toMatchObject({ flags: [], form_version: 1 });
    expect(pictures).toEqual([`enrolled-${language}`]);
  },
  180_000,
);

it('are stopped by each hard check, and pass the soft ones with one tap', async () => {
  const { played, run, saved, pictures } = await begin();
  played.airplane(true);
  // As in the job, a flow before this one has left a family of five on the phone.
  await run([
    flow('filled', { FAMILY: 'family-of-five', HOW: 'until=review', AT: 'review' }),
    flow('save', { COUNT: '1' }),
  ]);
  const five = fiveIn(ROOT, 1);
  const sixteen = familyIn(ROOT, 'family-of-sixteen');
  const nextYear = new Date().getFullYear() + 1;
  const checked = { one: householdIn(ROOT, 1).household, five: five.name, sixteen, nextYear };
  await run(checksOnScreen(checked, 3, { language: 'kn', ...offline }, TEXTS));
  const [, first, second, ...others] = await saved();
  expect(others).toEqual([]);
  mustSay(first, five.household);
  mustSay(second, sixteen);
  expect([first?.flags, second?.flags]).toEqual([[], PASSED_IN_SIXTEEN]);
  expect(pictures).toEqual([
    ...[
      'mandatory_missing',
      'mobile_not_ten_digits',
      'age_over_120',
      'date_in_future',
      'no_head',
    ].map((check) => `stopped-${check}`),
    'soft-checks',
  ]);
}, 180_000);

it('go on with no place that is half chosen, and find a village by its name', async () => {
  const { played, run, saved, pictures } = await begin();
  played.airplane(true);
  for (const [at, language] of (['kn', 'en'] as const).entries()) {
    const both = [householdIn(ROOT, 2 * at), householdIn(ROOT, 2 * at + 1)] as const;
    await run(placeStep(both, 2 * (at + 1), { language, ...offline }, TEXTS));
  }
  const households = await saved();
  expect(households).toHaveLength(4);
  for (const [number, content] of households.entries()) {
    const { household } = householdIn(ROOT, number);
    mustSay(content, number % 2 === 0 ? household : { ...household, place: ELSEWHERE });
  }
  const thrice = (language: string) =>
    ['taluk', 'village', 'taluk'].map((level) => `stopped-place-${level}-${language}`);
  expect(pictures).toEqual([...thrice('kn'), ...thrice('en')]);
}, 180_000);

it('bring a new, a renamed and a retired village with one check-in, and ask again where the household lives', async () => {
  const server = new FakePlaces(listOfApp());
  server.sessions.set(`cca_${ANNA_ID}`, ANNA_ID);
  const phone = new Phone();
  const { run, pictures } = await begin(phone);
  phone.reference.places = server;
  censusFor(phone, ANNA_ID);
  await run([flow('../places/begun')]);
  const [renamed, retired] = [server.named('Bellipura'), server.named('Kogilekoppa')];
  // What `tools/synthetic/places --next` changes in this taluk, for the small list of this app.
  server.load([
    { id: renamed.id, name_en: 'Muttinapura', name_kn: 'ಮುತ್ತಿನಪುರ' },
    { id: retired.id, status: 'retired' },
    {
      ...renamed,
      id: '59226e32-1c5a-427d-b4e2-a1feab9b41ab',
      ...{ name_en: 'Navilukatte', name_kn: 'ನವಿಲುಕಟ್ಟೆ' },
    },
  ]);
  await run([flow('../places/held', { VERSION: '2' }), flow('../places/changed')]);
  expect(pictures).toEqual(['places-version', 'place-update']);
  // The household went on in the new village, where it is counted now that it did not agree.
  const villageId = '59226e32-1c5a-427d-b4e2-a1feab9b41ab';
  expect(await running.store.records()?.declinedTally()).toEqual([{ villageId, count: 1 }]);
  // The family of five comes next on the oldest phone, and wants a new form at once.
  await run([agree(ONE)]);
}, 120_000);

it('leave no word of a family that does not agree after all, and one more in its village', async () => {
  const { played, run, saved } = await begin();
  played.airplane(true);
  /** Asked for as the driver does it, by the address of the self-check screen. */
  async function hits(): Promise<number> {
    await run([flow('../parts/open', { PAGE: 'self-check?do=search' })]);
    for (let look = 0; look < played.patience; look += 1) {
      const line = (await played.look()).find(({ id }) => id === 'check-records-search-hits');
      const [, count] = /: (\d+)$/.exec(line?.words.join(' ') ?? '') ?? [];
      if (count !== undefined) return Number(count);
      await played.rest();
    }
    throw new Error('the search did not answer');
  }
  // Nothing was saved yet, so the phone knows no village, and Home has nothing to count.
  await run(refusedAtOnce(TWO, 0, TEXTS));
  await run(withTheMarker(ONE, TEXTS));
  expect(await hits()).toBeGreaterThan(0);
  await run(refusedAfterAll(ONE, TEXTS));
  expect(await hits()).toBe(0);
  expect(await saved()).toEqual([]);
  const { village_id: villageId } = ONE.place;
  expect(TWO.place.village_id).toBe(villageId);
  expect(await running.store.records()?.declinedTally()).toEqual([{ villageId, count: 2 }]);
}, 120_000);

/** All that the store has of the unfinished households, the newest first. */
const unfinished = async () => (await running.store.records()?.listDrafts()) ?? [];

it('list two unfinished households, begin one beside them and open the one that is chosen', async () => {
  const { played, run, saved } = await begin();
  played.airplane(true);
  choose({ language: 'kn' });
  await run(leftByMaestro());
  const two = await unfinished();
  expect(two).toHaveLength(2);
  await run(listedAndBegun(ONE, TWO));
  const three = await unfinished();
  expect(three).toEqual([expect.objectContaining({ atHome: 'yes', answers: {} }), ...two]);
  await run(oldestResumed(ONE, TWO));
  expect(await unfinished()).toEqual(three);
  await run(allDiscarded(ONE, TWO, TEXTS));
  expect(await saved()).toEqual([]);
}, 120_000);

it('ask by the name of the family before a household is discarded, and take no other', async () => {
  const { played, run, saved } = await begin();
  played.airplane(true);
  await run(leftByMaestro());
  const two = await unfinished();
  await run(askedAndKept(ONE, TWO));
  expect(await unfinished()).toEqual(two);
  await run(newerDiscarded(ONE, TWO));
  expect(await unfinished()).toEqual(two.slice(1));
  await run(lastDiscarded(ONE));
  expect(await saved()).toEqual([]);
}, 120_000);

/** So `call-interrupt` and `storage-full-mid-form` take away what they have begun. */
it('take away the form that the driver itself has left on the last card of a family', async () => {
  const { run, saved } = await begin();
  const HOW = 'until=members&at=marital_status&beside=yes';
  await run([flow('filled', { FAMILY: 'family-of-five', HOW, AT: 'members' })]);
  await run(lastDiscarded(familyIn(ROOT, 'family-of-five')));
  expect(await saved()).toEqual([]);
}, 60_000);

/** On GitHub's Mac the first question of a new simulator once took longer than the app waits. */
it.each(['Android', 'iOS'] as const)(
  'wait on %s for a server that answers late',
  async (on) => {
    const phone = new Phone();
    const { run } = await begin(phone, on);
    const answers = [flow('../parts/server-answers')];
    const late = () => new NoAnswer('too_slow');
    phone.replies = [late(), late(), late(), { status: 'ready' }];
    await run(answers);
    expect(screen.getByTestId('server-asked')).toHaveTextContent('Question 4');
    expect(phone.replies).toEqual([]);
    phone.replies = Array.from({ length: 1000 }, late);
    await expect(run(answers)).rejects.toThrow(/server-answered/);
  },
  60_000,
);

/** What the driver of `kill-each-step` does over adb where no kill falls, on the pages themselves. */
it('leave the app at a question of each step, which takes both of its answers', async () => {
  const { played } = await begin();
  const told: string[] = [];
  jest.spyOn(console, 'info').mockImplementation((line: string) => void told.push(line));
  /** The page in an app that was ended, and what it says of the form in the end. */
  async function opened(page: string, mark: 'form' | 'stands') {
    await played.stop();
    told.length = 0;
    await played.open(`org.example.app://${page}`);
    const line = () => told.find((one) => one.startsWith(`${mark} `));
    while (line() === undefined) await played.rest();
    return line()?.split(' ').slice(1) ?? [];
  }
  /** The first of this name, as the driver finds it in the phone's own list of the screen. */
  async function spot(id: string, within?: string) {
    for (let look = 0; look < played.patience; look += 1) {
      const all = await played.look();
      const from = within === undefined ? 0 : all.findIndex((one) => one.id === within);
      const found = from === -1 ? undefined : all.slice(from).find((one) => one.id === id);
      if (found !== undefined) return found;
      await played.rest();
    }
    throw new Error(`"${id}" was not in sight`);
  }
  async function aWhile() {
    for (let round = 0; round < 60; round += 1) await played.rest();
  }
  async function give({ sight, way, within }: AtStep, hand: Hand) {
    await spot(sight);
    for (const id of way) await played.tap(await spot(id));
    const keys = 'keys' in hand ? hand.keys : hand.typed;
    if (keys === 'keyevent KEYCODE_DEL') await played.erase(1);
    else if (keys !== undefined) {
      await played.write(keys.replace(/^text /, '').replaceAll('%s', ' '));
    }
    // A list takes a moment to search, and what was typed is written down a second later.
    await aWhile();
    if ('choice' in hand) await played.tap(await spot(hand.choice, within));
    await aWhile();
  }
  const elsewhere = TWENTY.at(-1)?.place.village_id ?? '';
  let beside = '&beside=yes';
  for (const step of stepsOf(familyIn(ROOT, 'family-of-five'), elsewhere, TEXTS)) {
    const { page, question, card } = step;
    const at = question === page ? '' : `&at=${question}`;
    expect(
      await opened(`fill?household=family-of-five&until=${page}${at}${beside}`, 'form'),
    ).toEqual(['family-of-five', 'filled']);
    beside = '';
    const all = told.find((line) => line.startsWith('given '))?.slice('given '.length);
    const first = await opened('reopen', 'stands');
    expect(first).toEqual([page, question, card, all, expect.any(String)]);
    await give(step, step.other);
    const other = await opened('reopen', 'stands');
    expect(other).toEqual([...first.slice(0, 3), expect.any(String), first[4]]);
    expect(other[3]).not.toBe(all);
    await give(step, step.given);
    expect(await opened('reopen', 'stands')).toEqual(first);
  }
  expect(await running.store.records()?.listDrafts()).toHaveLength(1);
}, 180_000);

it('keep the version that a form was begun on, and take the new one for the next', async () => {
  const phone = new Phone();
  const forms = new FakeForms();
  forms.sessions.set(`cca_${ANNA_ID}`, ANNA_ID);
  const { run, saved } = await begin(phone);
  phone.reference.forms = forms;
  censusFor(phone, ANNA_ID);
  await run([flow('../form-versions/begun')]);
  forms.load(
    2,
    readFileSync(path.join(ROOT, 'server/tests/forms/fixtures/form-v0002.json'), 'utf8'),
  );
  forms.testers.add(ANNA_ID);
  await run([
    flow('../form-versions/holds', { NAME: 'test-group', VERSIONS: '1 published, 2 testing' }),
    flow('../form-versions/kept'),
    // The other member signs in after it.
    flow('../parts/sign-in-again'),
  ]);
  const households = await saved();
  expect(households.map(({ form_version }) => form_version)).toEqual([1, 2]);
  mustSay(households[0], ONE);
  mustSay(households[1], TWO);
}, 120_000);
