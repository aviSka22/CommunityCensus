import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { StyleSheet, type TextStyle } from 'react-native';

import { SECOND_TAP_MS } from '@/design-system/base/second-tap';
import { draw, keptOn, newPhone, press, setFault } from '@/dev/form-on-phone';
import { scalePhone, type Cell } from '@/dev/render';
import { appOn, familyOf, fillUpTo, THERE } from '@/services/collection/testing';

jest.mock('expo-router', () => ({
  useRouter: () => ({ dismissTo: () => undefined }),
  usePreventRemove: () => undefined,
}));
jest.mock('expo-network', () => ({
  addNetworkStateListener: () => ({ remove: () => undefined }),
  getNetworkStateAsync: () => Promise.resolve({ isConnected: true }),
}));

/** Time goes on between two taps, also from one test to the next, unless a test holds it. */
let now = 0;
let isHeld = false;
const holdTime = () => {
  now += SECOND_TAP_MS;
  isHeld = true;
};
beforeEach(() => {
  isHeld = false;
  jest.spyOn(performance, 'now').mockImplementation(() => (now += isHeld ? 0 : SECOND_TAP_MS));
});
afterEach(() => jest.restoreAllMocks());

const ONE = familyOf(1);
const HEAD = String(ONE.household['head_name']);
const HOUR_MS = 60 * 60 * 1000;

/**
 * Three unfinished households, an hour apart: at Review with a name, without a name but with its
 * village, and one of which nothing is known. Add household was tapped `after` the last of them.
 */
async function openList({ after = 0, ...cell }: Partial<Cell> & { after?: number } = {}) {
  const phone = newPhone();
  const app = await appOn(phone);
  const { flow, store, world } = app;
  const later = (ms: number) => {
    world.now = new Date(world.now.getTime() + ms);
  };
  await fillUpTo(app, 'review', ONE);
  await flow.close();
  later(HOUR_MS);
  await flow.startNew();
  flow.choosePlace(THERE);
  await fillUpTo(app, 'household');
  await flow.close();
  later(HOUR_MS);
  await flow.startNew();
  flow.meetAt('no');
  await flow.close();
  later(after);
  const ids = (await store.listDrafts()).map(({ recordId }) => recordId);
  await flow.start();
  await draw(app, cell);
  return { ...app, phone, ids };
}
/** The unfinished households as they stand on the storage, the oldest first. */
const draftsOn = async (phone: Parameters<typeof keptOn>[0]) =>
  (await keptOn(phone)).drafts.map(({ record_id: id }) => id);

const rows = () => screen.queryAllByTestId(/^draft-\d+$/);
const wordsOf = (number: number) =>
  within(screen.getByTestId(`draft-${number}`))
    .getAllByText(/./)
    .map(({ children }) => children[0]);
const step = () => screen.getByTestId(/^step-(?!progress|help)/).props['testID'] as string;
const named = (what: string) =>
  screen
    .queryAllByTestId(new RegExp(`^${what}-\\d+$`))
    .map(({ props }) => props['accessibilityLabel'] as string);

describe('the unfinished households', () => {
  it('stand under each other, the newest first, each with what is known of it', async () => {
    await openList();
    expect(rows()).toHaveLength(3);
    expect(wordsOf(1)).toEqual([
      ...['No name yet', 'Last changed: 8 Mar 2027, 1:16 PM', 'Step 1 of 5'],
      ...['Resume', 'Discard'],
    ]);
    expect(wordsOf(2)).toEqual([
      ...['No name yet', THERE.names.en, 'Last changed: 8 Mar 2027, 12:16 PM', 'Step 3 of 5'],
      ...['Resume', 'Discard'],
    ]);
    expect(wordsOf(3)).toEqual([
      ...[HEAD, 'Sample village 1', 'Last changed: 8 Mar 2027, 11:16 AM', 'Step 5 of 5'],
      ...['Resume', 'Discard'],
    ]);
    // One main button, and it says what it does.
    expect(screen.getByTestId('start-new')).toHaveAccessibleName('Start new');
  });

  it('have a name that is as large as a label at 200 percent, where a long one would break', async () => {
    await openList({ textSize: 'extraLarge' });
    const sizeOf = (words: string) =>
      (StyleSheet.flatten(screen.getByText(words).props['style']) as TextStyle).fontSize ?? 0;
    const village = 'Sample village 1';
    expect(sizeOf(HEAD)).toBeGreaterThan(sizeOf(village));
    await act(() => scalePhone(2));
    expect(sizeOf(HEAD)).toBe(sizeOf(village));
  });

  it('are told apart by whoever only hears the names of their buttons', async () => {
    await openList();
    const names = [
      'a family with no name yet, started 8 Mar 2027, 1:16 PM',
      `${THERE.names.en}, started 8 Mar 2027, 12:16 PM`,
      HEAD,
    ];
    expect(named('resume')).toEqual(names.map((name) => `Resume, ${name}`));
    expect(named('discard')).toEqual(names.map((name) => `Discard, ${name}`));
  });

  it.each([
    ['one second less than seven days', -1000, 0],
    ['seven days', 0, 1],
    ['a year', 365 * 24 * HOUR_MS, 3],
  ])('are marked when they are %s old, with an icon and words', async (_age, more, marked) => {
    // Of the oldest one, which was left two hours before the last.
    const { phone, ids } = await openList({ after: 7 * 24 * HOUR_MS - 2 * HOUR_MS + more });
    expect(screen.queryAllByText('Started over a week ago')).toHaveLength(marked);
    const icons = screen.queryAllByTestId('icon-waiting', { includeHiddenElements: true });
    expect(icons).toHaveLength(marked);
    if (marked === 1) expect(wordsOf(3)).toContain('Started over a week ago');
    // Not one of them has gone.
    expect(rows()).toHaveLength(3);
    expect(await draftsOn(phone)).toEqual(ids.toReversed());
  });

  it('open at their own step, one after another', async () => {
    const { flow } = await openList();
    await press('resume-3');
    expect(step()).toBe('step-review');
    expect(screen.getByTestId('review-head_name').props['accessibilityLabel']).toContain(HEAD);
    await act(() => flow.close());
    await act(() => flow.start());
    await press('resume-2');
    expect(step()).toBe('step-household');
  });

  it('stay beside a new one', async () => {
    const { phone, ids } = await openList();
    await press('start-new');
    expect(step()).toBe('step-meeting');
    const kept = await draftsOn(phone);
    expect(kept).toHaveLength(4);
    expect(kept).toEqual(expect.arrayContaining(ids));
  });
});

describe('Discard', () => {
  it.each([
    ['its head', 3, HEAD],
    ['its village and the time', 2, `${THERE.names.en}, started 8 Mar 2027, 12:16 PM`],
    ['the time alone', 1, 'a family with no name yet, started 8 Mar 2027, 1:16 PM'],
  ])('names the family by %s, and takes it away on the second tap', async (_by, number, name) => {
    const { phone, ids } = await openList();
    await press(`discard-${number}`);
    const question = within(screen.getByTestId('discard-question'));
    expect(question.getByText(`Discard the draft for ${name}?`)).toBeOnTheScreen();
    expect(question.getByText('This cannot be undone.')).toBeOnTheScreen();
    expect(question.getAllByRole('button')).toHaveLength(2);
    expect(await draftsOn(phone)).toHaveLength(3);
    await press('discard');
    expect(screen.queryByTestId('discard-question')).toBeNull();
    const left = ids.filter((_id, at) => at !== number - 1);
    expect(await draftsOn(phone)).toEqual(left.toReversed());
    expect(rows()).toHaveLength(2);
  });

  it('names it in Kannada too', async () => {
    await openList({ language: 'kn' });
    await press('discard-2');
    const [title] = within(screen.getByTestId('discard-question')).getAllByRole('header');
    expect(title).toHaveTextContent(/^\S.*, ಆರಂಭಿಸಿದ್ದು 8 ಮಾರ್ಚ್ 2027, .*12:16.*: ಈ ಕರಡನ್ನು ಅಳಿಸಬೇಕೇ\?$/);
    expect(title).toHaveTextContent(new RegExp(`^${THERE.names.kn}, `));
  });

  it.each(['the button', 'the phone'])('keeps everything after Keep by %s', async (by) => {
    const { phone } = await openList();
    await press('discard-1');
    // The phone tells the window of the dialog, which stands around it.
    const dialog = screen.getByTestId('discard-question').parent?.parent;
    if (by === 'the button') await press('keep');
    else await fireEvent(dialog ?? screen.getByTestId('no-dialog'), 'requestClose');
    expect(screen.queryByTestId('discard-question')).toBeNull();
    expect(rows()).toHaveLength(3);
    expect(await draftsOn(phone)).toHaveLength(3);
  });

  it('takes nothing for a double tap, whose second half lands on the question', async () => {
    const { phone } = await openList();
    holdTime();
    await press('discard-1');
    await press('discard');
    expect(screen.getByTestId('discard-question')).toBeOnTheScreen();
    expect(await draftsOn(phone)).toHaveLength(3);
  });

  it('leads to a new form after the last one', async () => {
    await openList();
    for (let left = 3; left > 0; left -= 1) {
      await press('discard-1');
      await press('discard');
    }
    expect(step()).toBe('step-meeting');
  });

  it.each([
    ['broken', /^Could not discard this draft\.It is as it was\. Please try again\./],
    ['full', /^This phone is full\.Nothing was changed\. Free some space and try again\./],
  ] as const)('says so on a %s phone, and is done when it is tried again', async (how, words) => {
    const { phone } = await openList();
    setFault(phone, how);
    await press('discard-1');
    await press('discard');
    expect(screen.getByTestId('state-error')).toHaveTextContent(words);
    expect(await draftsOn(phone)).toHaveLength(3);
    await press('back');
    expect(rows()).toHaveLength(3);
    await press('discard-1');
    await press('discard');
    setFault(phone, 'none');
    await press('retry');
    expect(rows()).toHaveLength(2);
    expect(await draftsOn(phone)).toHaveLength(2);
  });
});

it('the change of a saved household says that it holds it back, and cannot be discarded', async () => {
  const phone = newPhone();
  const app = await appOn(phone);
  await fillUpTo(app, 'review', ONE);
  await app.flow.save();
  await app.flow.close();
  const [saved] = await app.store.listRecords();
  await app.store.openChangeDraft(saved?.id ?? '');
  await app.flow.start();
  await draw(app);
  expect(wordsOf(1)).toEqual([
    ...[HEAD, 'Sample village 1', 'Last changed: 8 Mar 2027, 11:16 AM', 'Step 5 of 5'],
    ...['You are changing it. It is sent once you save.', 'Resume'],
  ]);
  await press('resume-1');
  expect(step()).toBe('step-review');
});

it('a household on a form that this app cannot draw stands there, and has no button', async () => {
  const phone = newPhone();
  const app = await appOn(phone);
  const { recordId } = await app.store.createDraft(9, 'meeting');
  await app.store.putAnswer(recordId, null, 'head_name', HEAD);
  await app.flow.start();
  await draw(app);
  expect(wordsOf(1)).toEqual([
    ...[HEAD, 'Last changed: 8 Mar 2027, 11:16 AM', 'Step 1 of 5'],
    'This app cannot open this draft yet. It is safe here.',
  ]);
  expect(within(screen.getByTestId('draft-1')).queryAllByRole('button')).toEqual([]);
  await press('start-new');
  expect(step()).toBe('step-meeting');
  expect(await draftsOn(phone)).toContain(recordId);
});

it('a list that cannot be read says that nothing is lost, and a new form can be begun', async () => {
  const phone = newPhone();
  const app = await appOn(phone);
  await fillUpTo(app, 'place', ONE);
  await app.flow.close();
  setFault(phone, 'unreadable');
  await app.flow.start();
  await draw(app);
  expect(screen.getByTestId('state-error')).toHaveTextContent(
    /^Could not read the drafts\.Nothing is lost\./,
  );
  setFault(phone, 'none');
  await press('retry');
  expect(rows()).toHaveLength(1);
  await act(() => app.flow.close());
  setFault(phone, 'unreadable');
  await act(() => app.flow.start());
  setFault(phone, 'none');
  await press('start-new');
  expect(step()).toBe('step-meeting');
  expect(await draftsOn(phone)).toHaveLength(2);
});
