import { screen, within } from '@testing-library/react-native';

import { SECOND_TAP_MS } from '@/design-system/base/second-tap';
import { draw, keptOn, newPhone, press, setFault } from '@/dev/form-on-phone';
import { renderIn, type Cell } from '@/dev/render';
import { appOn, familyOf, fillPage, fillUpTo, HERE, type App } from '@/services/collection/testing';
import { forgetNumber } from '@/services/record-store/household-keys';
import type { OnlineCheck } from '@/services/record-store/types';

import { PossibleDuplicateView } from './PossibleDuplicate';

const mockDismissTo = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ dismissTo: mockDismissTo }),
  usePreventRemove: () => undefined,
}));
jest.mock('expo-network', () => ({
  addNetworkStateListener: () => ({ remove: () => undefined }),
  getNetworkStateAsync: () => Promise.resolve({ isConnected: true }),
}));

/** Time goes on between two taps, also from one test to the next. */
let now = 0;
beforeEach(() => {
  mockDismissTo.mockClear();
  jest.spyOn(performance, 'now').mockImplementation(() => (now += SECOND_TAP_MS));
});
afterEach(() => jest.restoreAllMocks());

const FAMILY = familyOf(1);
const { head_name: head, mobile } = FAMILY.household;
const [HEAD, NUMBER] = [String(head), String(mobile)];
const OTHER_HEAD = 'ಬೇರೆ ಹೆಸರು';
const YES: OnlineCheck = {
  ...{ mobile: NUMBER, counted: true, date: '2027-02-27', day: '2027-03-08' },
  taluk: { id: 'far', names: { en: 'Far', kn: 'ದೂರ' } },
};

interface Opened extends Partial<Cell> {
  /** What is on the phone already: this family, saved or begun, with another name of its head. */
  readonly before?: 'saved' | 'draft' | 'nothing';
  readonly name?: string;
  readonly online?: OnlineCheck | null;
}
/** The household questions are answered. What Next finds is up to the test. */
async function openHousehold(opened: Opened = {}) {
  const { before = 'saved', name = OTHER_HEAD, online = null, ...cell } = opened;
  const phone = newPhone();
  const app: App = await appOn(phone);
  const { flow, world } = app;
  world.askOnline = () => Promise.resolve(online);
  const known = { ...FAMILY, household: { ...FAMILY.household, head_name: name } };
  if (before !== 'nothing') {
    await fillUpTo(app, 'review', known);
    if (before === 'saved') await flow.save();
    await flow.close();
  }
  await flow.startNew();
  while (flow.state().page !== 'household') {
    fillPage(flow, FAMILY);
    await flow.next();
  }
  fillPage(flow, FAMILY);
  await draw(app, cell);
  return { ...app, phone };
}

const step = () => screen.getByTestId(/^step-(?!progress|help)/).props['testID'] as string;
const wordsOf = (record: number) =>
  within(screen.getByTestId(`record-${record}`))
    .getAllByText(/./)
    .map(({ children }) => children[0]);

it('both households stand one above the other, and what is different says so', async () => {
  const { store } = await openHousehold();
  const [saved] = await store.listRecords();
  await press('next');
  expect(screen.getByRole('header', { name: 'This family may already be counted' })).toBeTruthy();
  expect(wordsOf(1)).toEqual([
    ...['This household', 'Head of the family', HEAD, 'Mobile number', NUMBER],
    ...['Village or ward', HERE.names.en],
  ]);
  expect(wordsOf(2)).toEqual([
    ...[`Household ${saved?.reference}`, 'Head of the family', OTHER_HEAD, 'Different'],
    ...['Mobile number', NUMBER, 'Village or ward', HERE.names.en, 'Date', '8 Mar 2027'],
  ]);
  expect(screen.queryByTestId('record-3')).toBeNull();
  expect(screen.queryByTestId('counted')).toBeNull();
  // Two choices, and Back.
  expect(screen.getAllByRole('button').map(({ props }) => String(props['testID']))).toEqual([
    ...['back', 'another-family', 'same-family'],
  ]);
});

it('a household whose details are gone from this phone says nothing of its number', async () => {
  const { store } = await openHousehold({ name: HEAD });
  const [saved] = await store.listRecords();
  await store.checkin.write((transaction) => forgetNumber(transaction, saved?.id ?? ''));
  await press('next');
  expect(wordsOf(2)).toEqual([
    ...[`Household ${saved?.reference}`, 'Head of the family', HEAD],
    ...['Village or ward', HERE.names.en, 'Date', '8 Mar 2027'],
  ]);
  // The number of this family stands above, and a draft without one still says so.
  expect(wordsOf(1)).toContain(NUMBER);
});

it('another family: the form goes on, and its answers stand', async () => {
  const { flow } = await openHousehold();
  const { answers } = flow.state();
  await press('next');
  await press('another-family');
  expect(step()).toBe('step-members');
  expect(flow.state().answers).toEqual(answers);
  await press('back');
  expect(step()).toBe('step-household');
  await press('next');
  expect(step()).toBe('step-members');
});

it('the same family: the form goes off the phone after a question, and the way leads Home', async () => {
  const { phone } = await openHousehold();
  await press('next');
  await press('same-family');
  const question = within(screen.getByTestId('discard-question'));
  expect(question.getByText(`Discard the draft for ${HEAD}?`)).toBeOnTheScreen();
  await press('keep');
  expect(screen.queryByTestId('discard-question')).toBeNull();
  expect(screen.getByTestId('possible-duplicate')).toBeOnTheScreen();
  expect((await keptOn(phone)).drafts).toHaveLength(1);
  await press('same-family');
  expect(mockDismissTo).not.toHaveBeenCalled();
  await press('discard');
  expect(mockDismissTo).toHaveBeenCalledWith('/');
  expect((await keptOn(phone)).drafts).toEqual([]);
});

it('the same family, begun before: the way leads to that draft', async () => {
  const { phone } = await openHousehold({ before: 'draft' });
  await press('next');
  expect(wordsOf(2).slice(0, 4)).toEqual(['Draft', 'Head of the family', OTHER_HEAD, 'Different']);
  await press('same-family');
  await press('discard');
  expect(mockDismissTo).not.toHaveBeenCalled();
  expect(screen.getByTestId('drafts')).toBeOnTheScreen();
  expect((await keptOn(phone)).drafts).toHaveLength(1);
  await press('resume-1');
  expect(screen.getByTestId('review-head_name').props['accessibilityLabel']).toContain(OTHER_HEAD);
});

it.each([
  ['en' as const, YES, /already on a household counted in Far on 27 Feb 2027\.$/],
  ['kn' as const, YES, /27 ಫೆಬ್ರ 2027 ರಂದು ದೂರ ತಾಲ್ಲೂಕಿನಲ್ಲಿ ಗಣತಿಯಾದ/],
  ['en' as const, { ...YES, taluk: null }, /already on a household counted on 27 Feb 2027\.$/],
  ['kn' as const, { ...YES, taluk: null }, /27 ಫೆಬ್ರ 2027 ರಂದು ಗಣತಿಯಾದ/],
])('a yes of the server adds one line (%s)', async (language, online, words) => {
  await openHousehold({ before: 'nothing', online, language });
  await press('next');
  expect(screen.getByTestId('counted')).toHaveTextContent(words);
  // What the server knows of that household stands nowhere, because it does not say it.
  expect(screen.getAllByTestId(/^record-/)).toHaveLength(1);
});

it('the change of a saved household cannot be discarded from here', async () => {
  const { flow } = await openHousehold();
  await press('next');
  const form = flow.state();
  const alike = form.alike && { ...form.alike, canDiscard: false };
  await renderIn(
    { language: 'en' },
    <PossibleDuplicateView form={{ ...form, alike }} flow={flow} offline={false} />,
  );
  expect(screen.getByTestId('another-family')).toBeOnTheScreen();
  expect(screen.queryByTestId('same-family')).toBeNull();
});

it('a phone that cannot look at its families says that the answers are safe, and goes on', async () => {
  const { phone } = await openHousehold();
  setFault(phone, 'unsearched');
  await press('next');
  expect(screen.getByText("Could not check this phone's families.")).toBeOnTheScreen();
  expect(screen.getByText('The answers are safe.')).toBeOnTheScreen();
  expect(screen.queryByTestId('another-family')).toBeNull();
  expect(screen.getByTestId('retry')).toHaveAccessibleName('Continue');
  await press('retry');
  expect(step()).toBe('step-members');
});

it('says that too where the server has said yes', async () => {
  const { phone } = await openHousehold({ online: YES });
  setFault(phone, 'unsearched');
  await press('next');
  expect(screen.getByTestId('counted')).toBeOnTheScreen();
  expect(within(screen.getByTestId('unread')).getByText('The answers are safe.')).toBeTruthy();
  await press('another-family');
  expect(step()).toBe('step-members');
});

it('Next is busy while the server is asked, and Back is not', async () => {
  const { world } = await openHousehold({ before: 'nothing' });
  world.askOnline = () => new Promise(() => undefined);
  await press('next');
  expect(screen.getByTestId('next')).toBeBusy();
  expect(step()).toBe('step-household');
  await press('back');
  expect(step()).toBe('step-place');
  expect(screen.getByTestId('next')).not.toBeBusy();
});
