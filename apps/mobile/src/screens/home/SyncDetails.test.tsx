import { screen, userEvent, within } from '@testing-library/react-native';

import { SECOND_TAP_MS } from '@/design-system/base/second-tap';
import { renderIn, type Cell } from '@/dev/render';
import type { SyncDetails } from '@/services/entries/pages';

import { SyncDetailsView, type SyncDetailsViewProps } from './SyncDetails';

jest.mock('expo-router', () => ({ useRouter: () => ({}) }));
jest.mock('@/services/local-store', () => ({ localStore: { subscribe: jest.fn() } }));

/** Time goes on between two taps, also from one test to the next. */
let now = 0;
beforeEach(() => {
  jest.spyOn(performance, 'now').mockImplementation(() => (now += SECOND_TAP_MS));
});
afterEach(() => jest.restoreAllMocks());

const none = () => undefined;
type Status = SyncDetailsViewProps['status'];
const AT_REST: Status = {
  ...{ isRunning: false, inFlight: [], nextRunAt: null },
  ...{ paused: null, sessionOver: null },
};
type Waiting = SyncDetails['records'][number];

const waiting = (id: string, change: Partial<Waiting> = {}): Waiting => ({
  ...{ id, reference: `K7FM-${id}`, headName: 'Synthetika Rao', villageId: 'v1' },
  ...{ firstSavedAt: '2027-03-08T05:46:03Z', state: 'saved', isHeld: false, isStuck: false },
  ...{ isChangeNotSent: false, serverStatus: null, isOpen: false, attempts: null },
  ...change,
});
const of = (records: readonly Waiting[], change: Partial<SyncDetails> = {}): SyncDetails => ({
  ...{ waiting: records.length, lastSyncAt: null, records, kept: 0 },
  ...change,
});

function draw(
  read: SyncDetails,
  change: Partial<SyncDetailsViewProps> = {},
  cell: Partial<Cell> = {},
) {
  return renderIn(
    { language: 'en', textSize: 'normal', ...cell },
    <SyncDetailsView
      details={{ state: 'ready', read }}
      progress={{ isSending: false, stopped: null }}
      status={AT_REST}
      offline={false}
      onSync={none}
      onSignInAgain={none}
      onReadAgain={none}
      onBack={none}
      {...change}
    />,
  );
}
const press = (element: Parameters<ReturnType<typeof userEvent.setup>['press']>[0]) =>
  userEvent.setup().press(element);
/** What one of the rows says, piece by piece. */
const lines = (number: number) =>
  within(screen.getByTestId(`waiting-${number}`))
    .getAllByText(/./)
    .map(({ children }) => children.join(''));

describe('the families that wait', () => {
  it('have a row each, by the reference and never by a name', async () => {
    await draw(of([waiting('0001'), waiting('0002'), waiting('0003')]));
    expect(screen.getByTestId('sync-state')).toHaveTextContent('3 families not yet sent');
    expect(screen.getAllByTestId(/^waiting-/)).toHaveLength(3);
    expect(lines(1)).toEqual(['K7FM-0001', 'On this phone', 'Not tried yet']);
    expect(lines(3)[0]).toBe('K7FM-0003');
    expect(screen.queryByText(/Synthetika/)).toBeNull();
  });

  it.each([
    ['out_of_reach', 'The server did not answer.', 'ಸರ್ವರ್ ಉತ್ತರಿಸಲಿಲ್ಲ.'],
    ['busy', 'The server is busy.', 'ಸರ್ವರ್‌ನಲ್ಲಿ ಈಗ ತುಂಬಾ ಕೆಲಸ ಇದೆ.'],
    ['session_expired', 'Sign in again to send', undefined],
    ['receipt_signature', 'The server could not take it yet.', undefined],
  ])('say how often each was tried and what came back: %s', async (lastAnswer, en, kn) => {
    const tried = of([
      waiting('0001', {
        attempts: { count: 3, lastAnswer, nextAt: '2027-03-08T06:16:00Z' },
      }),
    ]);
    await draw(tried);
    expect(lines(1)).toEqual([
      ...['K7FM-0001', 'On this phone', 'Tried 3 times', en],
      'Next try: 8 Mar 2027, 11:46 AM',
    ]);
    // The code of an engineer is for nobody's eyes.
    expect(lines(1).join()).not.toMatch(/_/);
    if (kn === undefined) return;
    await screen.unmount();
    await draw(tried, {}, { language: 'kn' });
    expect(lines(1)).toContain(kn);
  });

  it('say of one that the server had and has lost that it was tried, and not that it was refused', async () => {
    const attempts = { count: 1, lastAnswer: 'received', nextAt: null };
    await draw(of([waiting('0001', { attempts })]));
    expect(lines(1)).toEqual(['K7FM-0001', 'On this phone', 'Tried 1 time']);
  });

  it('say which of them is on its way, being changed, or in need of attention', async () => {
    const status = { ...AT_REST, isRunning: true, inFlight: ['0001', '0004'] };
    const attempts = { count: 1, lastAnswer: 'payload_hash', nextAt: null };
    const before = { count: 2, lastAnswer: 'busy', nextAt: '2027-03-08T06:16:00Z' };
    await draw(
      of([
        waiting('0001'),
        waiting('0002', { isOpen: true }),
        waiting('0003', { isStuck: true, attempts }),
        waiting('0004', { attempts: before }),
      ]),
      { status, progress: { isSending: true, stopped: null } },
    );
    expect(lines(1)).toEqual(['K7FM-0001', 'On this phone', 'Sending now', 'Not tried yet']);
    expect(lines(2)).toContain('You are changing it. It is sent once you save.');
    expect(lines(3)).toEqual([
      ...['K7FM-0003', 'Needs attention', 'Tried 1 time'],
      'The server could not take it yet.',
    ]);
    // How it went the last time is no news of one that is on its way again.
    expect(lines(4)).toEqual(['K7FM-0004', 'On this phone', 'Sending now', 'Tried 2 times']);
  });

  it('are counted too where no row can be shown of them', async () => {
    await draw(of([waiting('0001')], { waiting: 3, kept: 2 }));
    expect(screen.getByTestId('sync-state')).toHaveTextContent('3 families not yet sent');
    expect(screen.getByTestId('kept-waiting')).toHaveTextContent(
      '2 of them are in earlier work that is kept on this phone.',
    );
    await screen.unmount();
    await draw(of([waiting('0001')]));
    expect(screen.queryByTestId('kept-waiting')).toBeNull();
  });
});

describe('where all are sent', () => {
  const lastSyncAt = '2027-03-08T06:12:49.120000Z';

  it('says so with a tick, and when', async () => {
    await draw(of([], { lastSyncAt }));
    expect(screen.getByTestId('sync-state')).toHaveTextContent('All sent');
    expect(screen.getByTestId('icon-sent', { includeHiddenElements: true })).toBeOnTheScreen();
    expect(screen.getByTestId('last-sync')).toHaveTextContent('Last sync: 8 Mar 2027, 11:42 AM');
    expect(screen.queryAllByTestId(/^waiting-/)).toEqual([]);
  });

  it('gives no reason for what is no longer so, but for a sign-in', async () => {
    const stopped = (why: SyncDetailsViewProps['progress']['stopped']) => ({
      progress: { isSending: false, stopped: why },
    });
    await draw(of([], { lastSyncAt }), stopped('failed'));
    expect(screen.queryByTestId(/^why-/)).toBeNull();
    await screen.unmount();
    await draw(of([], { lastSyncAt }), stopped('sign_in_needed'));
    expect(screen.getByTestId('why-sign_in')).toBeOnTheScreen();
  });

  it('says that nothing was sent yet before the first time', async () => {
    await draw(of([waiting('0001')]));
    expect(screen.getByTestId('last-sync')).toHaveTextContent('Nothing has been sent yet');
  });
});

describe('why they are still here', () => {
  const ONE = of([waiting('0001')]);
  const paused = (why: Status['paused'], nextRunAt: string | null = null) => ({
    status: { ...AT_REST, paused: why, nextRunAt },
  });

  it.each<[string, Partial<SyncDetailsViewProps>, string, RegExp]>([
    ['the server is busy', paused('server_busy'), 'why-busy', /^The server is busy\./],
    ['no answer came', paused('no_network'), 'why-no_answer', /^The server did not answer\./],
    [
      'the date is wrong',
      paused('certificate_date'),
      'why-check_date',
      /^Check the date on this phone/,
    ],
    [
      'it did not work',
      { progress: { isSending: false, stopped: 'failed' } },
      'why-failed',
      /^Could not send\./,
    ],
  ])('is told when %s, and that they are safe', async (_when, change, testID, words) => {
    await draw(ONE, change);
    const why = screen.getByTestId(testID);
    expect(why).toHaveTextContent(words);
    expect(why).toHaveTextContent(/Your families are safe on this phone\.$/);
  });

  it('leads to the sign-in where that is what is missing', async () => {
    const onSignInAgain = jest.fn();
    await draw(ONE, { ...paused('sign_in'), onSignInAgain });
    await press(screen.getByRole('button', { name: 'Sign in again' }));
    expect(onSignInAgain).toHaveBeenCalledTimes(1);
  });

  it('comes with the time of the next try, where one comes by itself', async () => {
    const nextAt = '2027-03-08T06:16:00Z';
    const tried = of([
      waiting('0001', { attempts: { count: 3, lastAnswer: 'out_of_reach', nextAt } }),
    ]);
    await draw(tried, paused('server_busy', nextAt));
    expect(screen.getAllByText('Next try: 8 Mar 2027, 11:46 AM')).toHaveLength(2);
    await screen.unmount();
    // While a run goes on, there is no next one to be told of.
    await draw(ONE, { status: { ...AT_REST, isRunning: true, nextRunAt: nextAt } });
    expect(screen.queryByText(/^Next try/)).toBeNull();
    await screen.unmount();
    // Without a network it comes when there is one, whatever the plan was.
    await draw(tried, { ...paused('server_busy', nextAt), offline: true });
    expect(screen.queryByText(/^Next try/)).toBeNull();
    expect(screen.queryByTestId(/^why-/)).toBeNull();
    const row = ['K7FM-0001', 'On this phone', 'Tried 3 times', 'The server did not answer.'];
    expect(lines(1)).toEqual(row);
  });
});

describe('Sync now', () => {
  const ONE = of([waiting('0001')]);
  const button = () => screen.getByTestId('sync-now');

  it('starts a run, and is no button while one goes on, for whomever', async () => {
    const onSync = jest.fn();
    await draw(ONE, { onSync });
    expect(button()).toHaveAccessibleName('Sync now');
    await press(button());
    expect(onSync).toHaveBeenCalledTimes(1);
    await screen.unmount();
    await draw(ONE, { onSync, status: { ...AT_REST, isRunning: true } });
    expect(button()).toBeBusy();
    expect(button()).toBeDisabled();
    await press(button());
    expect(onSync).toHaveBeenCalledTimes(1);
  });

  it('says without a network that they go when there is one', async () => {
    const onSync = jest.fn();
    await draw(ONE, { onSync, offline: true });
    expect(screen.getByTestId('state-offline')).toBeOnTheScreen();
    expect(button()).toBeDisabled();
    expect(button()).toHaveAccessibleName('Sent when there is network');
    await press(button());
    expect(onSync).not.toHaveBeenCalled();
  });

  it('works also where the families cannot be read', async () => {
    const onSync = jest.fn();
    await draw(ONE, { details: { state: 'error' }, onSync });
    expect(screen.getByText(/Nothing is lost/)).toBeOnTheScreen();
    await press(button());
    expect(onSync).toHaveBeenCalledTimes(1);
  });
});

it('draws only the rows about the screen, however many wait', async () => {
  const many = Array.from({ length: 2000 }, (_, at) => waiting(String(at + 1).padStart(4, '0')));
  await draw(of(many));
  expect(screen.getByTestId('sync-state')).toHaveTextContent('2,000 families not yet sent');
  expect(screen.getAllByTestId(/^waiting-/).length).toBeLessThanOrEqual(30);
});
