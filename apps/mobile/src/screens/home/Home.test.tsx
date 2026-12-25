import { screen, userEvent, within } from '@testing-library/react-native';

import { AppText } from '@/design-system/base/AppText';
import { SECOND_TAP_MS } from '@/design-system/base/second-tap';
import { renderIn, type Cell } from '@/dev/render';
import type { Read } from '@/services/entries';
import type { HomeCounts } from '@/services/entries/pages';

import { HomeView, type HomeViewProps } from './Home';
import type { HomeSlots } from './slots';

jest.mock('expo-router', () => ({ useRouter: () => ({}) }));
jest.mock('@/services/local-store', () => ({ localStore: { subscribe: jest.fn() } }));

/** Time goes on between two taps, also from one test to the next. */
let now = 0;
beforeEach(() => {
  jest.spyOn(performance, 'now').mockImplementation(() => (now += SECOND_TAP_MS));
});
afterEach(() => jest.restoreAllMocks());

const none = () => undefined;
const counted = (change: Partial<HomeCounts> = {}): Read<HomeCounts> => ({
  state: 'ready',
  read: { own: 3, waiting: 1, needAttention: 0, lastSyncAt: null, othersWaiting: 0, ...change },
});
const NONE_YET = { own: 0, waiting: 0 };

function draw(change: Partial<HomeViewProps> = {}, cell: Partial<Cell> = {}) {
  return renderIn(
    { language: 'en', textSize: 'normal', ...cell },
    <HomeView
      counted={counted()}
      elsewhere={0}
      name="Synthetika"
      progress={{ isSending: false, stopped: null }}
      status={{ paused: null, sessionOver: null }}
      update={{ kind: 'none' }}
      tooOld={undefined}
      isDeclined={false}
      offline={false}
      onAdd={none}
      onReadAgain={none}
      onOpen={none}
      slots={{}}
      {...change}
    />,
  );
}

const press = (element: Parameters<ReturnType<typeof userEvent.setup>['press']>[0]) =>
  userEvent.setup().press(element);
/** An icon says nothing to a screen reader: the words beside it do. */
const HIDDEN = { includeHiddenElements: true };
const iconIn = (testID: string, icon: string) =>
  within(screen.getByTestId(testID)).queryByTestId(`icon-${icon}`, HIDDEN);

/** Everything on the page that has one of these names, from top to bottom. */
const order = (...names: readonly string[]) =>
  screen.container
    .queryAll(({ props }) => names.includes(String(props['testID'])))
    .map(({ props }) => props['testID'] as string)
    .filter((name, at, all) => all.indexOf(name) === at);

describe("Home's slots", () => {
  const piece = (name: string) => <AppText words={{ text: name }} testID={name} />;
  const FILLED: HomeSlots = {
    announcement: piece('announcement'),
    banner: piece('banner'),
    secondButton: piece('second-button'),
  };

  it.each<[string, Read<HomeCounts>, string[]]>([
    ['with families', counted(), ['home-count']],
    ['before the first family', counted(NONE_YET), []],
    ['while it reads', { state: 'loading' }, []],
    ['when it could not read', { state: 'error' }, []],
  ])('stand in their places %s', async (_when, now, content) => {
    await draw({ counted: now, slots: FILLED });
    const above = ['announcement', 'banner', 'profile-row'];
    const below = ['add-household', 'second-button'];
    expect(order(...above, 'home-count', ...below)).toEqual([...above, ...content, ...below]);
  });

  it('leave no trace while nothing is in them', async () => {
    await draw();
    const bare = JSON.stringify(screen.toJSON());
    await screen.unmount();
    // A piece that has nothing to say draws nothing, and is not to be seen either.
    const silent = <Silent />;
    await draw({ slots: { announcement: silent, banner: silent, secondButton: silent } });
    expect(JSON.stringify(screen.toJSON())).toBe(bare);
  });
});

function Silent() {
  return null;
}

describe('the own count', () => {
  it.each([
    ['en', 1, 'Thank you. You have added 1 family.'],
    ['en', 42, 'Thank you. You have added 42 families.'],
    ['kn', 1, 'ಧನ್ಯವಾದಗಳು. ನೀವು 1 ಕುಟುಂಬ ಸೇರಿಸಿದ್ದೀರಿ.'],
    ['kn', 42, 'ಧನ್ಯವಾದಗಳು. ನೀವು 42 ಕುಟುಂಬಗಳನ್ನು ಸೇರಿಸಿದ್ದೀರಿ.'],
  ] as const)('is a thank-you: %s, %i', async (language, own, words) => {
    await draw({ counted: counted({ own }) }, { language });
    expect(screen.getByTestId('home-count')).toHaveTextContent(words);
  });

  it('counts what only the server has, of which there is nothing to send', async () => {
    await draw({ elsewhere: 40 });
    expect(screen.getByTestId('home-count')).toHaveTextContent(/added 43 families\.$/);
    expect(screen.getByTestId('sync-status')).toBeOnTheScreen();
    // After a reinstall: the phone has none yet, and is no phone without a family.
    await screen.unmount();
    await draw({ counted: counted(NONE_YET), elsewhere: 40 });
    expect(screen.getByTestId('home-count')).toHaveTextContent(/added 40 families\.$/);
    expect(screen.queryByTestId('sync-status')).toBeNull();
  });

  it('is no thank-you for nothing', async () => {
    await draw({ counted: counted(NONE_YET) });
    expect(screen.getByText('No families yet')).toBeOnTheScreen();
    for (const absent of ['home-count', 'sync-status', 'home-attention', 'others-waiting']) {
      expect(screen.queryByTestId(absent)).toBeNull();
    }
  });
});

describe('the line on the sending', () => {
  it.each<[string, Partial<HomeCounts>, boolean, string, string]>([
    ['one waits', { waiting: 1 }, false, '1 family not yet sent', 'onThisPhone'],
    ['three wait', { waiting: 3 }, false, '3 families not yet sent', 'onThisPhone'],
    ['none waits', { waiting: 0 }, false, 'All sent', 'sent'],
    ['a run goes on', { waiting: 3 }, true, 'Sending now', 'onThisPhone'],
  ])('says how it stands when %s', async (_when, change, isSending, words, icon) => {
    await draw({ counted: counted(change), progress: { isSending, stopped: null } });
    expect(screen.getByTestId('sync-status')).toHaveTextContent(words);
    expect(iconIn('sync-status', icon)).not.toBeNull();
  });

  it('gives the last sync in Indian time, as the server told it, and opens Sync details', async () => {
    const onOpen = jest.fn();
    const lastSyncAt = '2027-03-07T19:12:49.120000Z';
    await draw({ counted: counted({ waiting: 0, lastSyncAt }), onOpen });
    const line = screen.getByTestId('sync-status');
    expect(line).toHaveTextContent(/^All sentLast sync: 8 Mar 2027, 12:42/);
    await press(line);
    expect(onOpen.mock.calls).toEqual([['/sync-details']]);
  });
});

describe('those that need attention', () => {
  it('have a line only where there are any, which opens My entries at them', async () => {
    const onOpen = jest.fn();
    await draw({ onOpen });
    expect(screen.queryByTestId('home-attention')).toBeNull();
    await screen.unmount();
    await draw({ counted: counted({ needAttention: 2 }), onOpen });
    const line = screen.getByTestId('home-attention');
    expect(line).toHaveTextContent('2 families need attention');
    expect(iconIn('home-attention', 'needsAttention')).not.toBeNull();
    await press(line);
    expect(onOpen.mock.calls).toEqual([
      [{ pathname: '/entries', params: { chip: 'needs_attention' } }],
    ]);
  });
});

describe('what stops the sending', () => {
  const stopped = (why: HomeViewProps['progress']['stopped']) => ({
    progress: { isSending: false, stopped: why },
  });

  it('asks for a new sign-in, also where all are sent, and leads to it', async () => {
    const onOpen = jest.fn();
    for (const waiting of [0, 2]) {
      await draw({ ...stopped('sign_in_needed'), counted: counted({ waiting }), onOpen });
      const banner = screen.getByTestId('sign-in-to-send');
      expect(banner).toHaveTextContent(/^Sign in again to send/);
      await press(within(banner).getByRole('button', { name: 'Sign in again' }));
      await screen.unmount();
    }
    expect(onOpen.mock.calls).toEqual([['/mobile'], ['/mobile']]);
  });

  it('asks for a look at the date of the phone', async () => {
    await draw(stopped('certificate_date'));
    expect(screen.getByTestId('check-date')).toHaveTextContent(/^Check the date on this phone/);
  });

  it.each([
    ['sign_in_needed', 'sign-in-to-send'],
    ['certificate_date', 'check-date'],
  ] as const)('stands above all counts, where a small phone shows it: %s', async (why, notice) => {
    for (const now of [counted(), { state: 'loading' }, { state: 'error' }] as const) {
      await draw({ ...stopped(why), counted: now });
      const below = now.state === 'ready' ? ['home-count', 'sync-status'] : [];
      const all = [notice, 'profile-row', ...below];
      expect(order(notice, 'profile-row', 'home-count', 'sync-status')).toEqual(all);
      await screen.unmount();
    }
  });

  it.each([
    ['sign_in_needed', { paused: null, sessionOver: 'session_expired' }, 'sign-in-to-send'],
    ['certificate_date', { paused: 'certificate_date', sessionOver: null }, 'check-date'],
  ] as const)('stands there also while a run goes on: %s', async (why, status, notice) => {
    await draw({ progress: { isSending: true, stopped: why }, status });
    expect(screen.getByTestId('sync-status')).toHaveTextContent('Sending now');
    expect(screen.getByTestId(notice)).toBeOnTheScreen();
  });

  it('is said nowhere on Home where the member can only wait: Sync details has it', async () => {
    await draw({ ...stopped('failed'), status: { paused: 'server_busy', sessionOver: null } });
    for (const absent of ['sign-in-to-send', 'check-date']) {
      expect(screen.queryByTestId(absent)).toBeNull();
    }
    expect(screen.getByTestId('sync-status')).toHaveTextContent('1 family not yet sent');
  });
});

describe('families that others added on this phone', () => {
  it.each([
    ['en', 1, '1 family that someone else added on this phone is not yet sent'],
    ['en', 5, '5 families that others added on this phone are not yet sent'],
  ] as const)('are a number and nothing else: %s, %i', async (language, othersWaiting, words) => {
    // Also for a member who has added none.
    await draw({ counted: counted({ ...NONE_YET, othersWaiting }) }, { language });
    expect(screen.getByTestId('others-waiting')).toHaveTextContent(words);
    expect(screen.getByTestId('home-count')).toHaveTextContent('No families yet');
    expect(screen.queryByTestId('sync-status')).toBeNull();
  });
});

describe('a newer app', () => {
  const required = (isStopped: boolean): HomeViewProps['update'] => ({
    ...{ kind: 'required', stopsOn: '2027-03-22', isStopped },
    ...{ told: 'required:9', isNew: false },
  });

  it('that is asked for has its date on Home, and Add household works on', async () => {
    const [onOpen, onAdd] = [jest.fn(), jest.fn()];
    await draw({ update: required(false), onOpen, onAdd });
    const notice = screen.getByTestId('update-by-date');
    expect(notice).toHaveTextContent(/^Please update the app by 22 Mar 2027/);
    await press(within(notice).getByRole('button', { name: 'Update the app' }));
    expect(onOpen.mock.calls).toEqual([['/update']]);
    await press(screen.getByTestId('add-household'));
    expect(onAdd).toHaveBeenCalledTimes(1);
  });

  it('stops Add household when its day has come, and says why', async () => {
    const [onOpen, onAdd, onUpdate] = [jest.fn(), jest.fn(), jest.fn()];
    await draw({ update: required(true), tooOld: { onUpdate }, onOpen, onAdd });
    expect(screen.queryByTestId('update-by-date')).toBeNull();
    const reason = screen.getByTestId('state-too-old');
    expect(reason).toHaveTextContent(/This app is too old/);
    await press(within(reason).getByRole('button', { name: 'Update the app' }));
    expect(onUpdate).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('add-household')).toBeDisabled();
    await press(screen.getByTestId('add-household'));
    expect(onAdd).not.toHaveBeenCalled();
    // All else is as before.
    await press(screen.getByTestId('sync-status'));
    expect(onOpen.mock.calls).toEqual([['/sync-details']]);
  });

  it('that is only there is told until the member has gone past it', async () => {
    const available = (isNew: boolean): HomeViewProps['update'] => ({
      ...{ kind: 'available', build: 9, version: '1.2.0', isNew },
    });
    await draw({ update: available(true) });
    expect(screen.getByTestId('newer-version')).toHaveTextContent(/^A new version of the app/);
    expect(screen.getByTestId('add-household')).toBeEnabled();
    await screen.unmount();
    await draw({ update: available(false) });
    expect(screen.queryByTestId('newer-version')).toBeNull();
  });
});

describe('the profile row', () => {
  it('has the initials and the name, and is the one way into Settings', async () => {
    const onOpen = jest.fn();
    await draw({ name: 'Anjali Rao', onOpen });
    const row = screen.getByTestId('profile-row');
    expect(row).toHaveTextContent(/Anjali Rao/);
    expect(within(row).getByText('A R', HIDDEN)).toBeOnTheScreen();
    expect(row).toHaveAccessibleName(/Anjali Rao/);
    await press(row);
    expect(onOpen.mock.calls).toEqual([['/settings']]);
  });

  it('is there without a name, and in every state of Home', async () => {
    for (const now of [counted(NONE_YET), { state: 'loading' }, { state: 'error' }] as const) {
      await draw({ name: null, counted: now });
      expect(screen.getByTestId('profile-row')).toHaveTextContent('Settings');
      await screen.unmount();
    }
  });
});

it('says that nothing is lost when it could not read, and lets the member go on', async () => {
  const [onReadAgain, onAdd] = [jest.fn(), jest.fn()];
  await draw({ counted: { state: 'error' }, onReadAgain, onAdd });
  expect(screen.getByText(/Nothing is lost/)).toBeOnTheScreen();
  await press(screen.getByRole('button', { name: 'Try again' }));
  expect(onReadAgain).toHaveBeenCalledTimes(1);
  await press(screen.getByTestId('add-household'));
  expect(onAdd).toHaveBeenCalledTimes(1);
});
