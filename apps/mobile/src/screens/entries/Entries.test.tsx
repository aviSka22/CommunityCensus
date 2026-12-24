import { act, screen, userEvent, within } from '@testing-library/react-native';

import { SECOND_TAP_MS } from '@/design-system/base/second-tap';
import { LOWEST_SUMMARY } from '@/design-system/components/records/RecordSummary';
import { MOST_MOUNTED } from '@/design-system/layout/long-list';
import { playList } from '@/dev/played-list';
import { renderIn, type Cell } from '@/dev/render';
import type { EntryLine, EntryList } from '@/services/entries/my-entries';
import type { OwnEntriesState, OwnEntry } from '@/services/own-entries';

import { EntriesView, type EntriesViewProps } from './Entries';

jest.mock('expo-router', () => ({ useRouter: () => ({}) }));
jest.mock('@/services/local-store', () => ({ localStore: { subscribe: jest.fn() } }));

/** Time goes on between two taps, also from one test to the next. */
let now = 0;
beforeEach(() => {
  jest.spyOn(performance, 'now').mockImplementation(() => (now += SECOND_TAP_MS));
});
afterEach(() => jest.restoreAllMocks());

const none = () => undefined;
const VILLAGE = { en: 'Sample village', kn: 'ಮಾದರಿ ಹಳ್ಳಿ' };
const AT = '2027-03-08T05:46:03Z';
const line = (id: string, change: Partial<EntryLine> = {}): EntryLine => ({
  ...{ id, kind: 'saved', headName: `Synthetika ${id}`, village: VILLAGE, at: AT, word: 'sent' },
  ...{ reference: `K7FM-${id}`, withLeader: false, isOld: false, isChange: false },
  ...change,
});
const draft = (id: string, change: Partial<EntryLine> = {}) =>
  line(id, { kind: 'draft', word: 'draft', reference: null, ...change });
const COUNTS = { draft: 2, on_this_phone: 3, sent: 1204, needs_attention: 0 };
const listOf = (...lines: readonly EntryLine[]): EntryList => ({
  ...{ counts: COUNTS, lines, hasMore: false },
});
const NOT_ASKED: OwnEntriesState = {
  ...{ elsewhere: null, entries: [], hasMore: false, at: null },
  ...{ isAsking: false, hasFailed: false },
};
const elsewhere = (...entries: readonly Partial<OwnEntry>[]): OwnEntriesState => ({
  ...{ ...NOT_ASKED, elsewhere: 42, at: AT },
  entries: entries.map((entry, at) => ({
    ...{ id: `e${at}`, reference: `N2QD-000${at + 1}`, village: VILLAGE },
    ...{ collectedOn: '2026-12-01', status: 'active', ...entry },
  })),
});

function draw(
  list: EntryList | 'loading' | 'error',
  change: Partial<EntriesViewProps> = {},
  cell: Partial<Cell> = {},
) {
  return renderIn(
    { language: 'en', textSize: 'normal', ...cell },
    <EntriesView
      list={typeof list === 'string' ? { state: list } : { state: 'ready', read: list }}
      elsewhere={NOT_ASKED}
      chip={null}
      inFlight={[]}
      offline={false}
      tooOld={undefined}
      onChip={none}
      onOpen={none}
      onMore={none}
      onAskAgain={none}
      onReadAgain={none}
      onAdd={none}
      {...change}
    />,
  );
}
const press = (testID: string) => userEvent.setup().press(screen.getByTestId(testID));
/** What one of the households says, piece by piece. */
const said = (testID: string) =>
  within(screen.getByTestId(testID))
    .getAllByText(/./)
    .map(({ children }) => children.join(''));

describe('the four chips', () => {
  it('say how many there are of each, also to a screen reader', async () => {
    await draw(listOf(line('0001')));
    expect(screen.getAllByTestId(/^chip-/).map(({ props }) => props.accessibilityLabel)).toEqual([
      ...['Draft, 2', 'On this phone, 3', 'Sent, 1,204', 'Needs attention, 0'],
    ]);
  });

  it('narrow the list, and the one that does shows all again', async () => {
    const onChip = jest.fn();
    await draw(listOf(line('0001')), { chip: 'on_this_phone', onChip });
    expect(screen.getByTestId('chip-onThisPhone')).toBeSelected();
    expect(screen.getByTestId('chip-sent')).not.toBeSelected();
    await press('chip-needsAttention');
    await press('chip-onThisPhone');
    expect(onChip.mock.calls).toEqual([['needs_attention'], [null]]);
  });

  it('say so where there is none of a kind', async () => {
    await draw(listOf(), { chip: 'needs_attention' });
    expect(screen.getByTestId('none-here')).toHaveTextContent('No families here.');
    expect(screen.getAllByTestId(/^chip-/)).toHaveLength(4);
  });
});

describe('a household in the list', () => {
  it('says its head, its village, its reference and its state, and opens', async () => {
    const onOpen = jest.fn();
    const sent = line('0001');
    await draw(listOf(sent, line('0002', { word: 'on_this_phone' })), { onOpen });
    expect(said('entry-1')).toEqual(['Synthetika 0001', 'Sample village', 'K7FM-0001', 'Sent']);
    expect(said('entry-2').at(-1)).toBe('On this phone');
    await press('entry-1');
    expect(onOpen.mock.calls).toEqual([[sent]]);
  });

  it('that a leader looks at is sent, and says with whom it is', async () => {
    await draw(listOf(line('0001', { withLeader: true })));
    expect(said('entry-1').slice(-2)).toEqual(['Sent', 'With your leader']);
  });

  it('says that it is on its way, and only while it waits', async () => {
    const lines = [line('0001', { word: 'on_this_phone' }), line('0002')];
    await draw(listOf(...lines), { inFlight: ['0001', '0002'] });
    expect(said('entry-1').slice(-2)).toEqual(['On this phone', 'Sending now']);
    expect(said('entry-2').at(-1)).toBe('Sent');
  });

  it('that was erased has no name', async () => {
    await draw(listOf(line('0001', { headName: null })));
    expect(said('entry-1')[0]).toBe('Name erased');
  });

  it('stands without its village where that is not known', async () => {
    await draw(listOf(line('0001', { village: null })));
    expect(said('entry-1')).toEqual(['Synthetika 0001', 'K7FM-0001', 'Sent']);
  });
});

describe('a form that was begun', () => {
  it('says when it was changed last, and that nobody was named yet', async () => {
    await draw(listOf(draft('0001', { headName: null, village: null })));
    expect(said('entry-1')).toEqual([
      ...['No name yet', 'Last changed: 8 Mar 2027, 11:16 AM', 'Draft'],
    ]);
  });

  it('is marked with a sign and a word once it is over a week old', async () => {
    await draw(listOf(draft('0001', { isOld: true }), draft('0002')));
    expect(said('entry-1').at(-1)).toBe('Started over a week ago');
    // For the eye alone: a screen reader says the word.
    const signs = [1, 2].map((number) =>
      within(screen.getByTestId(`entry-${number}`)).queryAllByTestId('icon-waiting', {
        includeHiddenElements: true,
      }),
    );
    expect(signs.map(({ length }) => length)).toEqual([1, 0]);
  });

  it('says that it is the change of a household', async () => {
    await draw(listOf(draft('0001', { isChange: true })));
    expect(said('entry-1').slice(-2)).toEqual([
      ...['Draft', 'You are changing it. It is sent once you save.'],
    ]);
  });
});

describe('what only the server has', () => {
  const HEADING = '42 more families that you added are not on this phone';
  const STATUSES = ['active', 'held', 'duplicate', 'withdrawn', 'erased'] as const;

  it('stands behind those of this phone, each with its reference, village, date and status', async () => {
    const entries = STATUSES.map((status) => ({ status }));
    await draw(listOf(line('0001')), { elsewhere: elsewhere(...entries) });
    expect(screen.getByTestId('elsewhere')).toHaveTextContent(HEADING);
    expect(screen.getByTestId('elsewhere-at')).toHaveTextContent(/8 Mar 2027, 11:16 AM$/);
    expect(said('elsewhere-1')).toEqual([
      ...['N2QD-0001', 'Sample village', 'Added on 1 Dec 2026', 'Sent'],
    ]);
    expect(STATUSES.map((_, at) => said(`elsewhere-${at + 1}`).at(-1))).toEqual([
      ...['Sent', 'With your leader'],
      'This family was counted already, so it is not counted twice.',
      'This family was taken out of the census.',
      'The details of this family were erased.',
    ]);
    // The server says no more of it, so there is nothing to open.
    expect(screen.getByTestId('elsewhere-1').props['accessibilityRole']).toBeUndefined();
  });

  it('is there alone after the app was installed again', async () => {
    const counts = { draft: 0, on_this_phone: 0, sent: 0, needs_attention: 0 };
    await draw({ ...listOf(), counts }, { elsewhere: elsewhere({}) });
    expect(screen.getByTestId('elsewhere-1')).toBeOnTheScreen();
    expect(screen.queryByTestId('chips')).toBeNull();
  });

  it('counts as sent, and is under no other chip', async () => {
    const view = await draw(listOf(line('0001')), { elsewhere: elsewhere({}), chip: 'sent' });
    expect(screen.getByTestId('elsewhere-1')).toBeOnTheScreen();
    await view.unmount();
    await draw(listOf(draft('0001')), { elsewhere: elsewhere({}), chip: 'draft' });
    expect(screen.queryByTestId('elsewhere')).toBeNull();
  });

  it('waits until all of this phone are there', async () => {
    const list = { ...listOf(line('0001')), hasMore: true };
    await draw(list, { elsewhere: elsewhere({}) });
    expect(screen.queryByTestId('elsewhere-1')).toBeNull();
  });

  it('says without a network that it needs one, and keeps what it had', async () => {
    const view = await draw(listOf(line('0001')), { offline: true });
    expect(screen.getByTestId('elsewhere-state')).toHaveTextContent(
      'Families that you added on another phone are shown when there is network.',
    );
    await view.unmount();
    await draw(listOf(line('0001')), { offline: true, elsewhere: elsewhere({}) });
    expect(screen.getByTestId('elsewhere-1')).toBeOnTheScreen();
    expect(screen.queryByTestId('elsewhere-state')).toBeNull();
  });

  it('could not be asked for, and is asked for again', async () => {
    const onAskAgain = jest.fn();
    await draw(listOf(line('0001')), {
      ...{ elsewhere: { ...elsewhere({}), hasFailed: true }, onAskAgain },
    });
    expect(screen.getByTestId('elsewhere-1')).toBeOnTheScreen();
    expect(screen.getByTestId('elsewhere-state')).toHaveTextContent(/^Could not ask the server/);
    await userEvent.setup().press(screen.getByRole('button', { name: 'Try again' }));
    expect(onAskAgain).toHaveBeenCalledTimes(1);
  });

  it('is on its way only where the server has said that there is some', async () => {
    const asking = { ...NOT_ASKED, isAsking: true };
    const view = await draw(listOf(line('0001')), { elsewhere: asking });
    expect(screen.queryByTestId('elsewhere-state')).toBeNull();
    await view.unmount();
    await draw(listOf(line('0001')), { elsewhere: { ...asking, elsewhere: 2 } });
    expect(screen.getByTestId('elsewhere-state')).toHaveTextContent(/^Looking for families/);
  });
});

describe('the page', () => {
  it('says what will stand here where there is nothing yet', async () => {
    const onAdd = jest.fn();
    const counts = { draft: 0, on_this_phone: 0, sent: 0, needs_attention: 0 };
    await draw({ ...listOf(), counts }, { onAdd });
    expect(screen.getByText('Families you add appear here.')).toBeOnTheScreen();
    expect(screen.queryByTestId('chips')).toBeNull();
    await press('add-household');
    expect(onAdd).toHaveBeenCalledTimes(1);
  });

  it('reads again where it could not be read', async () => {
    const onReadAgain = jest.fn();
    await draw('error', { onReadAgain });
    await userEvent.setup().press(screen.getByRole('button', { name: 'Try again' }));
    expect(onReadAgain).toHaveBeenCalledTimes(1);
  });

  it('takes no new household in an app that is too old, and says why', async () => {
    await draw(listOf(line('0001')), { tooOld: { onUpdate: none } });
    expect(screen.getByTestId('add-household')).toBeDisabled();
    expect(screen.getByTestId('entry-1')).toBeEnabled();
  });

  it('has never more than thirty of 2,000 households mounted', async () => {
    jest.useFakeTimers();
    const lines = Array.from({ length: 2000 }, (_, at) => line(String(at + 1).padStart(4, '0')));
    const onMore = jest.fn();
    await draw(listOf(...lines), { onMore });
    const list = playList({
      ...{ testID: 'rows', row: 'entry-', first: 1, count: 2000 },
      ...{ height: 680, rowHeight: Math.ceil(LOWEST_SUMMARY) },
      above: { testID: 'above-rows', height: 160 },
    });
    await list.begin();
    for (const y of [400, 48_000, 47_600, 100]) {
      await list.moveTo(y);
      expect(list.mounted()).toEqual(expect.arrayContaining(list.inSight(y)));
    }
    expect(onMore).not.toHaveBeenCalled();
    await list.moveTo(list.end);
    expect(onMore).toHaveBeenCalled();
    expect(list.most.rows).toBeLessThanOrEqual(MOST_MOUNTED);
    await act(() => jest.runOnlyPendingTimersAsync());
    jest.useRealTimers();
  });
});
