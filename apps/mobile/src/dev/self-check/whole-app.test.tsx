import { act, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import { ANNA as ANNAS_NUMBER, Phone, sentCode, signedIn } from '@/dev/phone';
import { choose } from '@/dev/render';
import { loadPages, openApp, press, running, signInOn, take } from '@/dev/whole-app';
import { ANNA, BINA, saveAny } from '@/services/record-store/testing';
import { FakeServer } from '@/services/sync/testing';

import { fillForm, givenHousehold } from '../fill/fill-form';
import households from '../../../../../tools/synthetic/phase1-households-20.json';

const mockWhole = () => jest.requireActual<typeof import('@/dev/whole-app')>('@/dev/whole-app');
jest.mock('@/services/auth', () => mockWhole().auth);
jest.mock('@/services/local-store', () => mockWhole().localStore);
jest.mock('@/services/collection/app-form', () => mockWhole().appForm);
jest.mock('@/services/places/app-places', () => mockWhole().appPlaces);
jest.mock('@/services/sending', () => mockWhole().sending);
jest.mock('expo-network', () => mockWhole().network);
// A test build names the page of its own checks.
jest.mock('@/services/app-info', () => ({
  ...jest.requireActual<object>('@/services/app-info'),
  readTestPage: () => '/self-check',
}));
// What needs a phone.
jest.mock('@/dev/self-check/toolchain/phone-parts', () => mockWhole().phoneParts);
jest.mock('@/dev/self-check/toolchain/checks', () => ({
  ...jest.requireActual<object>('@/dev/self-check/toolchain/checks'),
  runToolchainChecks: () => Promise.resolve([]),
}));
loadPages('(dev)/_layout.tsx', '(dev)/self-check.tsx');

const told: string[] = [];
beforeEach(async () => {
  told.length = 0;
  jest.spyOn(console, 'info').mockImplementation((line: string) => void told.push(line));
  await act(() => choose({ language: 'en', languageChosen: 'yes' }));
});
afterEach(() => jest.restoreAllMocks());

/**
 * The self-check screen on a phone where Anna is signed in, without a network until it gets one.
 * It is opened from Home, by its row in Settings, or by a link in an app that was closed.
 */
async function openCheck(link?: string) {
  const phone = await signInOn(new Phone(), ANNA, undefined, { device_id: ANNA });
  const server = new FakeServer();
  for (const member of [ANNA, BINA]) {
    server.sessions.set(`cca_${member}`, member);
    server.credentials.set(`ccu_${member}`, member);
  }
  await openApp(phone, link ?? '/', server.keys);
  if (link === undefined) await act(() => router.navigate('/self-check'));
  if (link === '/settings') await press('settings-test-page');
  await until('check-receipts-verify');
  return { phone, server };
}
/** The files are real ones and take their time. */
const rest = () =>
  take(async () => {
    await act(() => jest.advanceTimersByTimeAsync(50));
  });
async function until(testID: string) {
  while (screen.queryByTestId(testID) === null) await rest();
}
/** Presses the button, and waits for its report and for the sections that are read again after it. */
async function doIt(
  action: 'enter-households' | 'measure-form' | 'search' | 'send',
  report: string,
) {
  await press(`do-${action}`);
  await until(report);
  await act(() => jest.advanceTimersByTimeAsync(2000));
  while (screen.getByTestId(`do-${action}`).props['accessibilityState']?.busy === true)
    await rest();
}
interface Host {
  readonly props: Readonly<Record<string, unknown>>;
}
const said = (section: string) => {
  const lines = screen.container.queryAll(({ props }: Host) =>
    String(props['testID']).startsWith(`check-${section}-`),
  ) as unknown as Host[];
  return Object.fromEntries(
    lines.map(({ props }) => [
      String(props['testID']).replace(`check-${section}-`, ''),
      // Where a line may end inside an ID is for the eye alone.
      String(props['children'])
        .replaceAll('\u200B', '')
        .replace(/^[^:]+: /, ''),
    ]),
  );
};

/** Every text of the 20 households: names, mobiles, places and the codes of the answers. */
const leaves = (what: unknown): string[] =>
  typeof what === 'object' && what !== null
    ? Object.values(what).flatMap(leaves)
    : typeof what === 'string'
      ? [what]
      : [];
// The screen says "none" where there is nothing, and "yes" and "no" stand in no line of it.
const ANSWERS = new Set(leaves(households).filter((text) => text !== 'none'));
/** Everything that the screen shows or says to a screen reader, and what went to the phone's log. */
const everythingSaid = () => {
  const texts = screen.container.queryAll(() => true) as unknown as Host[];
  return [
    ...texts.flatMap(({ props }) => [props['children'], props['accessibilityLabel']]),
    ...told,
  ].filter((one): one is string => typeof one === 'string');
};
const answersIn = (texts: readonly string[]) =>
  [...ANSWERS].filter((answer) =>
    // A code is looked for as a whole word, a name or a number anywhere.
    /^[a-z][a-z0-9_]*$/.test(answer)
      ? texts.some((text) => text.split(/[^A-Za-z0-9_]+/).includes(answer))
      : texts.some((text) => text.includes(answer)),
  );

it('enters 20 households, sends them, and shows no name and no answer of them', async () => {
  const { phone, server } = await openCheck();
  expect(said('records')).toMatchObject({ all: '0', verified: '0 of 0', drafts: 'none' });

  await doIt('enter-households', 'check-records-entered');
  const entered = { all: '20', saved: '20', received: '0', verified: '20 of 20', drafts: 'none' };
  expect(said('records')).toMatchObject({ ...entered, entered: '20 of 20' });
  expect(screen.getByTestId('ok-records-entered')).toHaveTextContent('OK');
  expect(await running.store.records()?.countWaiting()).toBe(20);
  // No page of the form was drawn, so none of them was timed.
  expect(said('timings')).toMatchObject({ add_household: 'none', step: 'none', save: 'none' });

  phone.census = server;
  await doIt('send', 'check-sending-ending');
  expect(said('sending')).toEqual({
    ...{ received: '20', held: '0', 'failed-checks': '0', ending: 'all_sent' },
  });
  expect(said('records')).toMatchObject({ all: '20', saved: '0', received: '20' });
  expect(server.stored.size).toBe(20);

  // An unfinished form is the member's own. It is counted by its step, and nothing is put into it.
  await act(async () => {
    expect(await fillForm(running.collection, running.places, givenHousehold(20))).toBe('filled');
  });
  await doIt('enter-households', 'check-records-entered');
  expect(said('records')).toMatchObject({ entered: '0 of 20', stopped: 'form_open' });
  await act(() => running.collection.close());
  await doIt('enter-households', 'check-records-entered');
  expect(said('records')).toMatchObject({ entered: '0 of 20', stopped: 'draft_waits' });
  await doIt('measure-form', 'check-timings-entered');
  expect(said('timings')).toMatchObject({ entered: '0 of 10', stopped: 'draft_waits' });
  expect(said('records')).toMatchObject({
    ...{ all: '20', drafts: 'review', declined: 'none' },
    'draft-1': expect.stringMatching(/^[0-9a-f-]{36} [0-9a-f]{16}$/) as string,
  });
  expect(screen.getByTestId('failed-records-entered')).toHaveTextContent('Failed');
  // No household of the fixture is the one that is looked for.
  await doIt('search', 'check-records-search-hits');
  expect(said('records')).toMatchObject({ 'search-hits': '0' });

  expect(ANSWERS.size).toBeGreaterThan(60);
  expect(everythingSaid().length).toBeGreaterThan(100);
  expect(answersIn(everythingSaid())).toEqual([]);
}, 120_000);

it('is opened by the last row of Settings', async () => {
  await openCheck('/settings');
  expect(screen.getByTestId('self-check')).toBeOnTheScreen();
}, 60_000);

it.each([
  ['its button', '/self-check'],
  ['the address that the driver opens', '/self-check?do=measure-form&n=17'],
])(
  'times the form ten times over with its pages drawn, and shows the middle of each, after %s',
  async (_way, link) => {
    await openCheck(link);
    const isDriven = link.includes('do=');
    if (!isDriven) await press('do-measure-form');
    const before = ['meeting', 'consent', 'place', 'household'].map((page) => `step-${page}`);
    const after = ['members', 'respondent', 'review'].map((page) => `step-${page}`);
    // Saved goes away as soon as it was timed. None of the families is on the phone already.
    const all = [...before, 'possible-duplicate', ...after, 'home'];
    const inSight = () => all.find((page) => screen.queryByTestId(page) !== null);
    const drawn: string[] = [];
    while (screen.queryByTestId('check-receipts-verify') === null || drawn.length === 0) {
      await rest();
      const page = inSight();
      if (page !== undefined && page !== drawn.at(-1)) drawn.push(page);
    }
    const each = all.filter((page) => page !== 'possible-duplicate');
    expect(drawn).toEqual(Array.from({ length: 10 }, () => each).flat());

    const { add_household: added, step, save } = running.collection.timing.taken();
    expect([added.length, step.length, save.length]).toEqual([10, 60, 10]);
    const ofTheLastTen = expect.stringMatching(/^\d+ ms \(10\)$/) as string;
    expect(said('timings')).toMatchObject({
      ...{ add_household: ofTheLastTen, step: ofTheLastTen, save: ofTheLastTen },
    });
    expect(said('records')).toMatchObject({ all: '10', verified: '10 of 10', drafts: 'none' });
    // The driver waits for this line, and reads the times that come after it.
    const end = told.indexOf('check timings-entered 10 of 10');
    expect(told.slice(0, end)).not.toContainEqual(expect.stringMatching(/^timing save 10 /));
    expect(told.slice(end)).toContainEqual(expect.stringMatching(/^timing save 10 \d+$/));

    // A line may be lost on its way to the driver. So after a silence all of it is said again, from
    // the address on, though the form has stood before the screen meanwhile.
    const once = told.filter((line) => !line.startsWith('again '));
    expect(once.includes('opened 17')).toBe(isDriven);
    told.length = 0;
    await act(() => jest.advanceTimersByTimeAsync(5000));
    expect(told).toEqual(isDriven ? once.map((line) => `again ${line}`) : []);
  },
  120_000,
);

it('opens My entries and a household ten times each, once the phone was unlocked', async () => {
  const { phone } = await openCheck();
  await act(async () => {
    const store = running.store.records();
    if (store !== null) await saveAny(store);
  });
  await press('do-measure-pages');
  // The screen is another one by then, and has nothing but the times. The driver reads the report.
  while (!told.some((line) => line.startsWith('check timings-opened '))) await rest();
  expect(told).toContain('check timings-opened 10 of 10');
  await until('check-timings-record');
  const ofTheLastTen = expect.stringMatching(/^\d+ ms \(10\)$/) as string;
  expect(said('timings')).toMatchObject({ entries: ofTheLastTen, record: ofTheLastTen });
  expect(phone.ownLock.asked).toHaveLength(1);
}, 60_000);

it('says how many the server held, and how many receipts failed a check', async () => {
  const { phone, server } = await openCheck();
  const save = (count: number) =>
    act(async () => {
      for (let one = 0; one < count; one += 1) {
        const store = running.store.records();
        if (store !== null) await saveAny(store);
      }
    });
  await save(3);
  phone.census = server;
  server.refused.set(ANNA, [403, 'member_switched_off']);
  await doIt('send', 'check-sending-ending');
  expect(said('sending')).toEqual({
    ...{ received: '0', held: '3', 'failed-checks': '0', ending: 'all_sent' },
  });
  expect(said('records')).toMatchObject({ held: '3' });

  phone.census = null;
  await save(2);
  // She is let in again. Until she signs in, her households go on the credential and are held.
  server.refused.clear();
  phone.replies = [sentCode, signedIn(ANNA, { device_id: ANNA })];
  await act(async () => {
    await running.auth.requestCode(ANNAS_NUMBER);
    await running.auth.verifyCode('123456');
  });
  let answered = 0;
  server.receipt = (receipt) => ({ ...receipt, rev: (answered += 1) === 1 ? 9 : receipt.rev });
  phone.census = server;
  await doIt('send', 'check-sending-ending');
  expect(said('sending')).toEqual({
    ...{ received: '1', held: '0', 'failed-checks': '1', ending: 'some_left' },
  });
  expect(screen.getByTestId('failed-sending-failed-checks')).toHaveTextContent('Failed');
  expect(said('records')).toMatchObject({ all: '5', saved: '1', received: '1', held: '3' });
}, 60_000);

it('tells of the run that was under way when the button was pressed', async () => {
  const { phone, server } = await openCheck();
  let answer = (): void => undefined;
  server.arriving = () => new Promise((resolve) => (answer = resolve));
  phone.census = server;
  await act(async () => {
    const store = running.store.records();
    if (store !== null) await saveAny(store);
    // The Save has started a run by itself. The server has it, and says nothing yet.
    await jest.advanceTimersByTimeAsync(50);
  });
  expect(server.requests).toHaveLength(1);
  await press('do-send');
  await act(() => jest.advanceTimersByTimeAsync(1000));
  expect(said('sending')).toEqual({});
  expect(screen.getByTestId('do-send')).toBeBusy();
  await act(async () => answer());
  await until('check-sending-ending');
  expect(said('sending')).toMatchObject({ received: '1', ending: 'all_sent' });
  expect(server.requests).toHaveLength(1);
}, 60_000);

it('stops entering when the screen is left, and reads anew when it is back', async () => {
  await openCheck();
  const { save } = running.collection;
  let goOn = (): void => undefined;
  const isLeft = new Promise<void>((resolve) => (goOn = resolve));
  let saves = 0;
  jest.spyOn(running.collection, 'save').mockImplementation(async () => {
    await save();
    if ((saves += 1) === 3) await isLeft;
  });
  await press('do-enter-households');
  await act(() => router.navigate('/gallery'));
  await act(async () => goOn());
  await act(() => jest.advanceTimersByTimeAsync(2000));
  expect(await running.store.records()?.countWaiting()).toBe(3);
  told.length = 0;
  await act(() => router.back());
  while (!told.includes('check records-all 3')) await rest();
  expect(said('records')).toMatchObject({ all: '3', entered: '3 of 20', stopped: 'left' });
  expect(said('records')).toMatchObject({ drafts: 'none' });
}, 60_000);

it('asks for nothing where nobody is signed in', async () => {
  await openApp(new Phone(), '/self-check');
  await until('check-receipts-verify');
  expect(said('records')).toEqual({ member: 'nobody' });
  await doIt('enter-households', 'check-records-entered');
  expect(said('records')).toMatchObject({ entered: '0 of 20', stopped: 'nobody_signed_in' });
  await doIt('send', 'check-sending-ending');
  expect(said('sending')).toEqual({ ending: 'nobody_signed_in' });
}, 60_000);
