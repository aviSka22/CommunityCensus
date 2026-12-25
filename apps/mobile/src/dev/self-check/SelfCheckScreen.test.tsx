import { screen, userEvent } from '@testing-library/react-native';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { SECOND_TAP_MS } from '@/design-system/base/second-tap';
import { size } from '@/design-system/tokens';
import { matrix, renderIn } from '@/dev/render';
import { translate, type Language } from '@/i18n';
import type { AppInfo } from '@/services/app-info';
import type { Mark } from '@/services/collection/timing';
import { formText } from '@/services/form-engine/definitions/testing';
import type { StoredVersion } from '@/services/form-engine/understand';
import type { HeldPlaces } from '@/services/places/store';
import type { LocationRule, RecordContent, SavedRecord } from '@/services/record-store/types';
import type { Run } from '@/services/sending';

import { SelfCheckScreen } from './SelfCheckScreen';

import testKeys from '../../../../../data/reference/receipt/test-public-keys.json';

/** What the services answer. Nothing on the screen may come from anywhere else. */
interface World {
  readonly info: AppInfo;
  readonly keys: readonly string[];
  readonly open: readonly number[];
  readonly taken: Readonly<Record<Mark, readonly number[]>>;
  readonly preview: readonly number[];
  readonly pages: Readonly<Record<'entries' | 'record', readonly number[]>>;
  readonly byState: Readonly<Record<SavedRecord['state'], number>>;
  readonly looked: number;
  readonly wrong: number;
  readonly drafts: readonly string[];
  readonly declined: readonly { readonly villageId: string; readonly count: number }[];
  readonly newest: Pick<RecordContent, 'form_version' | 'location' | 'flags'>;
  readonly run: Omit<Run, 'memberId'>;
  readonly forms: readonly StoredVersion[];
  readonly rules: readonly LocationRule[];
  readonly places: Awaited<ReturnType<HeldPlaces['about']>>;
  readonly lock: { readonly by: string; readonly isOpen: boolean };
}

const startsAt = '2026-12-01T00:00:00Z';
const formOf = (versionNo: number, status: StoredVersion['status'], text: string) => ({
  ...{ versionNo, status, startsAt },
  definition: JSON.parse(text) as unknown,
});
const newerFormat = formText(3).replace('"format": 1', '"format": 2');

const addresses = { apiBaseUrl: 'https://api.test.example.org', storeUrl: '' };
const KEY_ID = testKeys[0]?.key_id ?? 'no key';
const ONE: World = {
  info: { variant: 'preview', version: '0.1.0', buildNumber: '7', ...addresses },
  keys: [KEY_ID],
  // The first of the eleven is too old to count, so the middle is 2050 and not 2000.
  open: [100, 1600, 1700, 1800, 1900, 2000, 2100, 2200, 2300, 2400, 2500],
  taken: { add_household: [310], step: [90, 70], save: [60, 40, 50] },
  // The middle one counts, not a slow one.
  preview: [30, 10, 9000, 20],
  pages: { entries: [420, 380], record: [150] },
  byState: { saved: 1, received: 13, held: 2, secured: 3, trimmed: 4 },
  looked: 24,
  wrong: 0,
  drafts: ['review'],
  declined: [
    { villageId: 'v1', count: 3 },
    { villageId: 'v2', count: 1 },
  ],
  newest: {
    form_version: 1,
    location: { reason: 'met_elsewhere' },
    flags: ['head_under_18', 'same_name_twice'],
  },
  run: { ending: 'all_sent', received: 11, held: 5, failedChecks: 0, stayed: 0 },
  forms: [formOf(1, 'published', formText(1))],
  rules: ['try'],
  places: { listId: 'synthetic-1', version: 1, count: 30_294 },
  lock: { by: 'pin', isOpen: false },
};
const ANOTHER: World = {
  info: { variant: 'development', version: '0.2.0', buildNumber: '8', ...addresses },
  keys: [],
  open: [],
  taken: { add_household: [], step: [120], save: [80, 90] },
  preview: [],
  pages: { entries: [], record: [640] },
  byState: { saved: 5, received: 6, held: 7, secured: 8, trimmed: 9 },
  looked: 35,
  wrong: 1,
  drafts: [],
  declined: [],
  newest: {
    form_version: 3,
    location: { lat_ud: 10_000_000, lon_ud: 70_000_000, accuracy_m: 5, at: startsAt },
    flags: [],
  },
  run: { ending: 'some_left', received: 1, held: 0, failedChecks: 3, stayed: 0 },
  forms: [formOf(1, 'published', formText(1)), formOf(3, 'testing', newerFormat)],
  rules: ['off', 'required'],
  places: { listId: 'karnataka-1', version: 12, count: 31_007 },
  lock: { by: 'phone', isOpen: true },
};

let mockWorld = ONE;
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
  useFocusEffect(effect: () => () => void) {
    jest.requireActual<typeof import('react')>('react').useEffect(effect, [effect]);
  },
}));
jest.mock('@/services/app-info', () => ({
  readAppInfo: () => mockWorld.info,
  readReceiptKeys: () => mockWorld.keys.map((key_id) => ({ key_id })),
}));
jest.mock('@/dev/form-preview/step-timing', () => ({
  stepTiming: { taken: () => ({ step: mockWorld.preview }) },
}));
jest.mock('@/services/entries/page-timing', () => ({
  TIMED_PAGES: ['entries', 'record'],
  pageTiming: { taken: () => mockWorld.pages },
}));
jest.mock('@/services/app-open', () => ({ appOpen: { taken: () => mockWorld.open } }));
jest.mock('@/services/auth', () => ({
  auth: {
    holdings: () => Promise.resolve({ session: true, device: true, upload: false }),
    state: () => ({ memberId: 'anna' }),
  },
}));
const mockCloseAfter = jest.fn();
jest.mock('@/services/app-lock', () => ({
  appLock: {
    look: () => Promise.resolve({ by: mockWorld.lock.by }),
    isOpen: () => mockWorld.lock.isOpen,
    closeAfter: (milliseconds: number) => void mockCloseAfter(milliseconds),
  },
}));
jest.mock('@/services/collection/app-form', () => ({
  appForm: {
    state: () => ({ stage: 'closed' }),
    timing: { taken: () => mockWorld.taken, forget: () => undefined },
  },
}));
jest.mock('@/services/local-store', () => ({
  localStore: {
    forms: () => ({
      versions: () => mockWorld.forms,
      locationRules: () => new Map(mockWorld.rules.map((rule, at) => [`place ${at}`, rule])),
    }),
    records: () => ({
      memberId: 'anna',
      verifyAllHashes: () =>
        Promise.resolve({
          looked: mockWorld.looked,
          wrong: Array.from({ length: mockWorld.wrong }),
        }),
      countByState: () => Promise.resolve(mockWorld.byState),
      listDrafts: () =>
        Promise.resolve(
          ['place', ...mockWorld.drafts].map((step, at) => ({
            recordId: `${mockWorld.info.variant}-${at}`,
            step,
          })),
        ),
      declinedTally: () => Promise.resolve(mockWorld.declined),
      listRecords: () => Promise.resolve([{ id: 'newest', latestRev: 2 }, { id: 'older' }]),
      readRevision: (id: string, rev: number) =>
        Promise.resolve(
          id === 'newest' && rev === 2
            ? { bytes: new TextEncoder().encode(JSON.stringify(mockWorld.newest)) }
            : null,
        ),
    }),
  },
}));
jest.mock('@/services/places/app-places', () => ({
  places: { about: () => Promise.resolve(mockWorld.places) },
}));
jest.mock('@/services/sending', () => ({
  sending: { syncNow: () => Promise.resolve({ memberId: 'anna', ...mockWorld.run }) },
  lastRun: () => null,
}));
jest.mock('@/dev/self-check/toolchain/phone-parts', () => {
  const { PhoneFolder } =
    jest.requireActual<typeof import('@/storage/node/phone')>('@/storage/node/phone');
  const phone = new PhoneFolder();
  phone.hasCipher = false;
  return {
    phoneParts: {
      ...phone.parts(),
      isOutOfBackup: () => true,
      keyStore: { set: () => Promise.resolve(), get: () => Promise.resolve(null) },
      fonts: () => [],
    },
  };
});
jest.mock('expo-network', () => ({
  addNetworkStateListener: () => ({ remove: () => undefined }),
  getNetworkStateAsync: () => Promise.resolve({ isConnected: true }),
}));

interface Host {
  readonly props: Readonly<Record<string, unknown>>;
}
const hosts = (is: (props: Host['props']) => boolean) =>
  screen.container.queryAll(({ props }: Host) => is(props)) as unknown as Host[];

const TITLES = [
  ...(['title', 'build', 'timings', 'records', 'sending', 'receipts', 'forms'] as const),
  ...(['places', 'lock'] as const),
] as const;
/** By its test ID, what each line of the sections says after its label. */
const SECTIONS = /^check-(build|timings|records|sending|receipts|forms|places|lock)-/;
const said = () =>
  Object.fromEntries(
    hosts(({ testID }) => SECTIONS.test(String(testID))).map(({ props }) => {
      const id = String(props['testID']);
      const { children } = screen.getByTestId(id).props as { children: string };
      return [id.replace('check-', ''), children.replace(/^[^:]+: /, '')];
    }),
  );
/** The verdicts that stand beside the lines. */
const verdicts = (kind: 'ok' | 'failed') =>
  hosts(({ testID }) => String(testID).startsWith(`${kind}-`)).map(({ props }) =>
    String(props['testID']).replace(`${kind}-`, ''),
  );

async function openIn(world: World, cell: Parameters<typeof renderIn>[0] = { language: 'en' }) {
  mockWorld = world;
  const drawn = await renderIn(cell, <SelfCheckScreen />);
  await screen.findByTestId('check-lock-now', undefined, { timeout: 20_000 });
  return drawn;
}
/** Later than the second tap of a double tap, which a button does not take. */
async function pressed(testID: string) {
  await new Promise((goOn) => setTimeout(goOn, SECOND_TAP_MS));
  await userEvent.press(screen.getByTestId(testID));
}

describe('the self-check screen', () => {
  const told = jest.fn();
  beforeEach(() => {
    told.mockClear();
    jest.spyOn(console, 'info').mockImplementation(told);
  });
  afterEach(() => jest.restoreAllMocks());

  it('begins with the lines of the toolchain, the same in both languages', async () => {
    await openIn(ONE, { language: 'kn' });
    const lines = hosts(({ testID }) => /^(check|held)-[a-z]+$/.test(String(testID)));
    expect(lines.map(({ props }) => props['testID'])).toEqual([
      ...['check-cipher', 'check-writer', 'check-backup', 'check-hash', 'check-record'],
      ...['check-signature', 'check-keystore', 'check-font', 'check-network'],
      ...['held-session', 'held-device', 'held-upload'],
    ]);
    expect(screen.getByText('Database cipher: no cipher: failed')).toBeOnTheScreen();
    expect(screen.getByText('Network: on: ok')).toBeOnTheScreen();
    expect(screen.getByText('Session: held')).toBeOnTheScreen();
    expect(screen.getByText('Device code: held')).toBeOnTheScreen();
    expect(screen.getByText('Upload credential: none')).toBeOnTheScreen();
  });

  it('says what the services measured', async () => {
    await openIn(ONE);
    await pressed('do-send');
    await screen.findByTestId('check-sending-ending');
    expect(said()).toEqual({
      'build-variant': 'preview',
      'build-version': '0.1.0',
      'build-number': '7',
      'build-receipt-keys': KEY_ID,
      'timings-open': '2050 ms (10)',
      'timings-add_household': '310 ms (1)',
      'timings-step': '80 ms (2)',
      'timings-save': '50 ms (3)',
      'timings-entries': '400 ms (2)',
      'timings-record': '150 ms (1)',
      'timings-preview_step': '25 ms (4)',
      'records-all': '23',
      'records-saved': '1',
      'records-received': '13',
      'records-held': '2',
      'records-secured': '3',
      'records-trimmed': '4',
      'records-verified': '24 of 24',
      'records-drafts': 'place, review',
      'records-draft-1': expect.stringMatching(/^preview-0 [0-9a-f]{16}$/) as string,
      'records-draft-2': expect.stringMatching(/^preview-1 [0-9a-f]{16}$/) as string,
      'records-declined': 'v1 3, v2 1',
      'records-newest-form': '1',
      'records-newest-flags': 'head_under_18, same_name_twice',
      'records-newest-location': 'met_elsewhere',
      'sending-received': '11',
      'sending-held': '5',
      'sending-failed-checks': '0',
      'sending-ending': 'all_sent',
      'receipts-passed': '18 of 18',
      'receipts-verify': expect.stringMatching(/^\d+(\.\d)? ms \(100\)$/) as string,
      'forms-held': '1 published',
      'forms-not-understood': 'none',
      'forms-location-rules': 'try 1',
      'places-list': 'synthetic-1',
      'places-version': '1',
      'places-count': '30294',
      'lock-way': 'pin',
      'lock-now': 'locked',
    });
    expect(verdicts('ok')).toEqual([
      ...['build-receipt-keys', 'records-verified', 'sending-failed-checks', 'sending-ending'],
      ...['receipts-passed', 'forms-not-understood'],
    ]);
    expect(verdicts('failed')).toEqual([]);
  });

  it('writes down no number of its own: another phone says something else in every line', async () => {
    const { unmount } = await openIn(ONE);
    await pressed('do-send');
    await screen.findByTestId('check-sending-ending');
    const first = said();
    await unmount();
    await openIn({ ...ANOTHER, drafts: ['household'] });
    await pressed('do-send');
    await screen.findByTestId('check-sending-ending');
    const second = said();
    expect(Object.keys(second)).toEqual(Object.keys(first));
    // The vectors and their time are measured in receipts.test.ts.
    const same = Object.keys(first).filter((id) => first[id] === second[id]);
    expect(same.filter((id) => !id.startsWith('receipts-'))).toEqual([]);
    expect(verdicts('failed')).toEqual([
      ...['build-receipt-keys', 'records-verified', 'sending-failed-checks', 'sending-ending'],
      'forms-not-understood',
    ]);
  });

  it('tells the phone’s log the same, with the times before the records', async () => {
    await openIn(ONE);
    const lines = told.mock.calls.flat().map(String);
    expect(lines.filter((line) => /^(timing|store) /.test(line))).toEqual([
      'timing add_household 1 310',
      'timing step 2 80',
      'timing save 3 50',
      'store 23 24 place,review',
    ]);
    const checks = lines.filter((line) => line.startsWith('check '));
    expect(checks).toEqual(Object.entries(said()).map(([id, value]) => `check ${id} ${value}`));
  });

  it('forgets the last report as soon as the button is pressed again', async () => {
    await openIn(ONE);
    await pressed('do-send');
    expect(await screen.findByTestId('check-sending-received')).toHaveTextContent('Received: 11');
    let answer = (): void => undefined;
    const { sending } = jest.requireMock<{ sending: { syncNow: () => Promise<unknown> } }>(
      '@/services/sending',
    );
    jest.spyOn(sending, 'syncNow').mockReturnValueOnce(
      new Promise((over) => {
        answer = () => over({ memberId: 'anna', ...ANOTHER.run });
      }),
    );
    await pressed('do-send');
    expect(screen.queryByTestId('check-sending-received')).toBeNull();
    expect(screen.getByTestId('do-send')).toBeBusy();
    expect(screen.getByTestId('do-enter-households')).toBeDisabled();
    answer();
    expect(await screen.findByTestId('check-sending-received')).toHaveTextContent('Received: 1');
  });

  it('says so where a part could not be read, and goes on with the next', async () => {
    const { localStore } = jest.requireMock<{ localStore: { records: () => unknown } }>(
      '@/services/local-store',
    );
    jest.spyOn(localStore, 'records').mockReturnValue({
      verifyAllHashes: () => Promise.reject(new Error('head_name: Synthetika')),
    });
    await openIn(ONE);
    expect(screen.getByTestId('check-records-unread')).toHaveTextContent(/: error$/);
    expect(verdicts('failed')).toEqual(['records-unread']);
    expect(told.mock.calls.flat().join('\n')).not.toContain('Synthetika');
  });

  it('has the lock close sooner for a flow, and as for everybody again', async () => {
    await openIn(ONE);
    await screen.findByTestId('check-lock-now');
    await pressed('do-lock-soon');
    await pressed('do-lock-usual');
    expect(mockCloseAfter.mock.calls).toEqual([[5000], [15 * 60 * 1000]]);
  });

  it('leads to the gallery', async () => {
    await openIn(ONE, { language: 'kn' });
    expect(screen.getByRole('button', { name: 'ಗ್ಯಾಲರಿ ತೆರೆಯಿರಿ' })).toBeEnabled();
    await pressed('open-gallery');
    expect(mockPush).toHaveBeenCalledWith('/gallery');
  });

  it.each(matrix)(
    'is worded, named and large enough to press in $language, $theme, $textSize, phone at $phoneScale',
    async (cell) => {
      await openIn(ANOTHER, cell);
      await pressed('do-send');
      await screen.findByTestId('check-sending-ending');
      expect(translate.missing.size).toBe(0);
      const headings = screen
        .getAllByRole('header')
        .map(({ props }) => props['children'] as string);
      expect(headings).toEqual(TITLES.map((key) => translate(cell.language, `self_check.${key}`)));
      const controls = hosts((props) => typeof props['onClick'] === 'function');
      expect(controls.map(({ props }) => props['testID'])).toEqual([
        ...['open-gallery', 'do-measure-form', 'do-measure-pages', 'do-enter-households'],
        ...['do-fill-phone', 'do-search', 'do-send', 'do-search-places'],
        ...['do-lock-soon', 'do-lock-usual'],
      ]);
      for (const { props } of controls) {
        expect(props['accessibilityLabel']).toMatch(/\S/);
        expect(props['accessibilityRole']).toBe('button');
        const style = StyleSheet.flatten(props['style'] as StyleProp<ViewStyle>);
        expect(style?.minHeight).toBeGreaterThanOrEqual(size.touchMin);
        expect(style?.minWidth).toBeGreaterThanOrEqual(size.touchMin);
      }
      // A verdict is a word and an icon, never a colour alone.
      for (const id of verdicts('failed')) {
        expect(screen.getByTestId(`failed-${id}`)).toHaveTextContent(
          translate(cell.language, 'self_check.wrong'),
        );
      }
    },
  );

  it('speaks the language of the member in every label', async () => {
    const labelsIn = async (language: Language) => {
      const { unmount } = await openIn(ONE, { language });
      const labels = hosts(({ testID }) => SECTIONS.test(String(testID))).map(
        ({ props }) => String(props['children']).split(': ')[0],
      );
      await unmount();
      return labels;
    };
    const [kannada, english] = [await labelsIn('kn'), await labelsIn('en')];
    expect(kannada).toHaveLength(english.length);
    expect(kannada.filter((label, at) => label === english[at])).toEqual([]);
  });
});
