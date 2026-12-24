import { writeFileSync } from 'node:fs';
import path from 'node:path';

import { act, screen } from '@testing-library/react-native';

import { withLineEnds } from '@/design-system/base/line-ends';
import { ForcedStateContext } from '@/design-system/states/forced-state';
import { translate, type Language, type Words } from '@/i18n';

import { nameOf } from '../../../e2e/screens/cells';
import { formPages, PAGES as FIXED } from '../../../e2e/screens/pages';
import { GALLERY } from '../gallery/pages';
import { renderIn } from '../render';

import { captureName, CaptureScreen, readCapture, type Capture } from './CaptureScreen';
import { SCREENS } from './screens';

jest.mock('@/dev/form-preview/form-files');
jest.mock('expo-network', () => ({
  addNetworkStateListener: () => ({ remove: () => undefined }),
  getNetworkStateAsync: () => Promise.resolve({ isConnected: true }),
}));
jest.mock('@/design-system/probe/boxes', () => ({
  isAstray: () => false,
  isClipped: () => false,
  isSmall: () => false,
  pointsBelow: () => 0,
}));

const mockKeys = new Set<string>();
jest.mock('@/i18n/translate', () => {
  const actual = jest.requireActual<typeof import('@/i18n/translate')>('@/i18n/translate');
  const listening = (language: Language, words: Words) => {
    const { key, count } =
      typeof words === 'string' ? { key: words } : 'key' in words ? words : { key: null };
    if (key !== null) {
      // A sentence with a count is two texts in the language files.
      for (const form of count === undefined ? [''] : ['_one', '_other']) mockKeys.add(key + form);
    }
    return actual.translate(language, words);
  };
  return {
    ...actual,
    translate: Object.assign(listening, { missing: actual.translate.missing }),
  };
});

/** Which texts each picture of the harness shows, for the sheet of the native reader. */
const shownIn: Record<string, string[]> = {};
beforeEach(() => {
  mockKeys.clear();
  jest.spyOn(console, 'info').mockImplementation(() => undefined);
});
afterAll(() => {
  // `tools/phone/screen-keys` names the file.
  const file = process.env.SCREEN_KEYS;
  if (file !== undefined) writeFileSync(file, `${JSON.stringify(shownIn, null, 2)}\n`);
});

const PAGES = [...FIXED, ...formPages(path.join(__dirname, '../../../../..'))];
const CELL = { language: 'kn', theme: 'light', textSize: 'extraLarge' } as const;

describe('the page list', () => {
  // The probe speaks once a page stood still for a while: a time that a busy machine stretches.
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('names every screen that can be captured, and no other', () => {
    expect([...new Set(PAGES.map((page) => page.screen))].sort()).toEqual(
      Object.keys(SCREENS).sort(),
    );
    expect(PAGES.filter((page) => page.screen.startsWith('gallery-'))).toHaveLength(
      Object.keys(GALLERY).length,
    );
  });

  it.each(PAGES.flatMap((page) => page.states.map((state) => ({ ...page, page, state }))))(
    '$screen opens as $state, with every text',
    async ({ page, screen: name, state, fixture, planted }) => {
      const capture: Capture = { screen: name, state, fixture, ...CELL };
      await renderIn({ language: 'en', theme: 'dark' }, <CaptureScreen capture={capture} />);
      await act(() => jest.advanceTimersByTimeAsync(1000));
      const drawn = withLineEnds(captureName(capture, 1));
      expect(screen.getByTestId('probe-page')).toHaveTextContent(drawn);
      expect(screen.getByTestId('probe-missing')).toHaveTextContent('0');
      expect(translate.missing.size).toBe(0);
      expect(mockKeys.size).toBeGreaterThan(0);
      if (planted !== undefined) return;
      // The tall pictures show a page to its end; the other states are taken on the usual phone.
      const cell = { language: 'kn', theme: 'light', phoneScale: 1 } as const;
      const picture =
        state === page.states[0]
          ? `look/${nameOf({ page, state, ...cell, textSize: 'normal' })}`
          : `phone/${nameOf({ page, state, ...cell, textSize: 'extraLarge' })}`;
      shownIn[`${picture}.png`] = [...mockKeys].sort();
    },
  );
});

it('a page in trouble says what is its own, and not what stands on another page (S15)', async () => {
  const [page] = FIXED.filter(
    ({ screen: name, states }) => name === 'possible-duplicate' && states.includes('error'),
  );
  const Page = SCREENS['possible-duplicate']!;
  await renderIn(
    {},
    <ForcedStateContext value="error">
      <Page fixture={`${page?.fixture}`} />
    </ForcedStateContext>,
  );
  expect(mockKeys).toContain('duplicate.unread');
});

describe('the address of a page', () => {
  const address = { screen: 'sample', state: 'error', fixture: 'default', ...CELL };

  it('is read whole', () => {
    expect(readCapture(address)).toEqual(address);
  });

  it.each([
    { ...address, screen: 'nowhere' },
    { ...address, screen: 'toString' },
    { ...address, state: 'broken' },
    { ...address, language: 'ta' },
    { ...address, theme: 'blue' },
    { ...address, textSize: 'huge' },
    {},
  ])('is refused when a part of it is unknown: %j', (wrong) => {
    expect(readCapture(wrong)).toBeNull();
  });
});
