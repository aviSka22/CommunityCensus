import { screen } from '@testing-library/react-native';

import { translate } from '@/i18n';

import { PAGES } from '../../../e2e/screens/pages';
import { GALLERY } from '../gallery/pages';
import { renderIn } from '../render';

import { captureName, CaptureScreen, readCapture, type Capture } from './CaptureScreen';
import { SCREENS } from './screens';

jest.mock('expo-network', () => ({
  addNetworkStateListener: () => ({ remove: () => undefined }),
  getNetworkStateAsync: () => Promise.resolve({ isConnected: true }),
}));
jest.mock('@/design-system/probe/boxes', () => ({ isClipped: () => false, isSmall: () => false }));

const CELL = { language: 'kn', theme: 'light', textSize: 'extraLarge' } as const;

describe('the page list', () => {
  it('names every screen that can be captured, and no other', () => {
    expect([...new Set(PAGES.map((page) => page.screen))].sort()).toEqual(
      Object.keys(SCREENS).sort(),
    );
    expect(PAGES.filter((page) => page.screen.startsWith('gallery-'))).toHaveLength(
      Object.keys(GALLERY).length,
    );
  });

  it.each(PAGES.flatMap((page) => page.states.map((state) => ({ ...page, state }))))(
    '$screen opens as $state, with every text',
    async ({ screen: name, state, fixture }) => {
      const capture: Capture = { screen: name, state, fixture, ...CELL };
      await renderIn({ language: 'en', theme: 'dark' }, <CaptureScreen capture={capture} />);
      expect(await screen.findByTestId('probe-page')).toHaveTextContent(captureName(capture));
      expect(screen.getByTestId('probe-missing')).toHaveTextContent('0');
      expect(translate.missing.size).toBe(0);
    },
  );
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
