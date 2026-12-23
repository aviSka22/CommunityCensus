/**
 * The flows of the form, step by step from the files that Maestro runs, on the whole app: its
 * pages, its form, its store. What only a phone can say is left to the phone: how long it takes,
 * and what a small screen shows after how much scrolling.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { ANNA, Phone } from '@/dev/phone';
import { choose } from '@/dev/render';
import { listOfApp, loadPages, running, signInOn } from '@/dev/whole-app';
import { contentOf } from '@/services/collection/testing';
import { FakeForms } from '@/services/form-engine/definitions/testing';
import { FakePlaces } from '@/services/places/testing';
import type { RecordContent } from '@/services/record-store/types';

import { phoneWithTheApp } from '../on-the-app';
import { playerOn, type Env } from '../player';

import { checksOnScreen, enrol, PASSED_IN_SIXTEEN } from './enrol';
import { familyIn, textsIn, twentyIn } from './given';
import { flow, levelsOf, throughTheForm, type Flow, type Household } from './household';
import { ELSEWHERE, placeStep } from './place-step';

const mockWhole = () => jest.requireActual<typeof import('@/dev/whole-app')>('@/dev/whole-app');
jest.mock('@/services/auth', () => mockWhole().auth);
jest.mock('@/services/local-store', () => mockWhole().localStore);
jest.mock('@/services/collection/app-form', () => mockWhole().appForm);
jest.mock('@/services/places/app-places', () => mockWhole().appPlaces);
jest.mock('@/services/sending', () => mockWhole().sending);
jest.mock('expo-network', () => mockWhole().network);
jest.mock('@/dev/form-preview/form-files');
// What needs a phone. The other lines of the self-check screen are the real ones.
jest.mock('@/dev/self-check/toolchain/phone-parts', () => ({ phoneParts: {} }));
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
  ...['_layout', 'self-check', 'fill', 'capture', 'gallery/index'].map(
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
  const declining = flow('decline', { COUNT: '2', ...levelsOf(ONE.place, TEXTS) });
  await run([flow('holds', { COUNT: '2' }), declining]);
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
  const [five, sixteen] = ['family-of-five', 'family-of-sixteen'].map((name) =>
    familyIn(ROOT, name),
  );
  if (five === undefined || sixteen === undefined) throw new Error('no family');
  const nextYear = new Date().getFullYear() + 1;
  await run(
    checksOnScreen({ one: ONE, sixteen, nextYear }, 2, { language: 'kn', ...offline }, TEXTS),
  );
  const [first, second, ...others] = await saved();
  expect(others).toEqual([]);
  mustSay(first, five);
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
    await run(placeStep([ONE, TWO], 2 * (at + 1), { language, ...offline }, TEXTS));
  }
  const households = await saved();
  const moved = { ...TWO, place: ELSEWHERE };
  expect(households).toHaveLength(4);
  for (const [at, one] of [ONE, moved, ONE, moved].entries()) mustSay(households[at], one);
  const thrice = (language: string) =>
    ['taluk', 'village', 'taluk'].map((level) => `stopped-place-${level}-${language}`);
  expect(pictures).toEqual([...thrice('kn'), ...thrice('en')]);
}, 180_000);

it('bring a new, a renamed and a retired village with one opening, and ask again where the household lives', async () => {
  const server = new FakePlaces(listOfApp());
  server.sessions.set(`cca_${ANNA_ID}`, ANNA_ID);
  const phone = new Phone();
  const { run, pictures } = await begin(phone);
  phone.reference.places = server;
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
  const [draft, ...others] = (await running.store.records()?.listDrafts()) ?? [];
  expect(others).toEqual([]);
  expect(draft).toMatchObject({ place: { village_id: '59226e32-1c5a-427d-b4e2-a1feab9b41ab' } });
}, 120_000);

it('keep the version that a form was begun on, and take the new one for the next', async () => {
  const phone = new Phone();
  const forms = new FakeForms();
  forms.sessions.set(`cca_${ANNA_ID}`, ANNA_ID);
  const { run, saved } = await begin(phone);
  phone.reference.forms = forms;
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
