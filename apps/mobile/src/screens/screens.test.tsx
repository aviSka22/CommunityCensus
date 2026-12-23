import path from 'node:path';

import { screen } from '@testing-library/react-native';
import { ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';

import { ForcedStateContext } from '@/design-system/states/forced-state';
import { size, space } from '@/design-system/tokens';
import { SCREENS } from '@/dev/capture/screens';
import { matrix, pageMoved, renderIn } from '@/dev/render';
import { translate } from '@/i18n';

import { formPages, PAGES } from '../../e2e/screens/pages';

jest.mock('@/dev/form-preview/form-files');
jest.mock('expo-network', () => ({
  addNetworkStateListener: () => ({ remove: () => undefined }),
  getNetworkStateAsync: () => Promise.resolve({ isConnected: true }),
}));
jest.mock('expo-router', () => ({ useRouter: () => ({}) }));
// The views are given everything; what joins them to the phone is not part of a page.
jest.mock('@/services/local-store', () => ({ localStore: { subscribe: jest.fn() } }));

interface Host {
  readonly props: Readonly<Record<string, unknown>>;
}

/** The app's own screens and the form, in the states and with the content of the screenshot matrix. */
const OWN = [...PAGES, ...formPages(path.join(__dirname, '../../../..'))]
  .filter(
    ({ screen: name, planted }) =>
      planted === undefined && name !== 'sample' && !name.startsWith('gallery-'),
  )
  .flatMap((page) => page.states.map((state) => ({ ...page, name: page.screen, state })));

/** Where the member can only wait. Every other page has something to press. */
const ONLY_WAITING = ['encryption-gate, checking'];

/** Everything that can be pressed, filled in or switched. */
const controls = () =>
  screen.container.queryAll(
    ({ props }: Host) => typeof props['onClick'] === 'function' || 'onChangeText' in props,
  ) as unknown as Host[];

describe.each(matrix)('in $language, $theme, $textSize, phone at $phoneScale', (cell) => {
  it.each(OWN)(
    '$name, $state ($fixture): worded, named and large enough to press',
    async (page) => {
      const Page = SCREENS[page.name];
      if (Page === undefined) throw new Error(page.name);
      await renderIn(
        cell,
        <ForcedStateContext value={page.state}>
          <Page fixture={page.fixture} />
        </ForcedStateContext>,
      );
      expect(translate.missing.size).toBe(0);
      const isOnlyWaiting = ONLY_WAITING.includes(`${page.name}, ${page.fixture}`);
      expect(controls().length > 0).toBe(!isOnlyWaiting);
      if (isOnlyWaiting) expect(screen.getByRole('progressbar')).toHaveAccessibleName(/\S/);
      for (const { props } of controls()) {
        expect(props['accessibilityLabel']).toMatch(/\S/);
        const style = StyleSheet.flatten<ViewStyle>(props['style'] as ViewStyle) ?? {};
        expect(style.minHeight).toBeGreaterThanOrEqual(size.touchMin);
        if ('onChangeText' in props) continue;
        expect(props['accessibilityRole']).toBeTruthy();
        expect(style.minWidth).toBeGreaterThanOrEqual(size.touchMin);
      }
    },
  );
});

it.each([
  { text: 'the largest in-app size', phoneScale: 1, moves: [] },
  { text: '200 percent', phoneScale: 2, moves: [[{ y: 500 - space.lg, animated: false }]] },
])('without a network, at $text, Saved shows that the family is', async ({ phoneScale, moves }) => {
  // Nothing is laid out in a test, so the words are told where they stand: below the strip.
  const measureLayout = View.prototype.measureLayout as jest.Mock;
  measureLayout.mockImplementation((_page, tell: (x: number, y: number) => void) => tell(0, 500));
  const scrollTo = ScrollView.prototype.scrollTo as jest.Mock;
  scrollTo.mockClear();
  const Saved = SCREENS['saved']!;
  await renderIn(
    { textSize: 'extraLarge', phoneScale },
    <ForcedStateContext value="offline">
      <Saved fixture="default" />
    </ForcedStateContext>,
  );
  await pageMoved();
  expect(scrollTo.mock.calls).toEqual(moves);
});
