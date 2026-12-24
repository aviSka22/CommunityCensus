import { screen } from '@testing-library/react-native';
import { StyleSheet, type ViewStyle } from 'react-native';

import { size } from '@/design-system/tokens';
import { translate, type Language } from '@/i18n';

import { matrix, renderIn } from '../render';

import { nothing } from './Example';
import { GalleryPageScreen } from './GalleryScreen';
import { GALLERY, type GalleryPageId } from './pages';

jest.mock('expo-network', () => ({
  addNetworkStateListener: () => ({ remove: () => undefined }),
  getNetworkStateAsync: () => Promise.resolve({ isConnected: true }),
}));

const PAGES = Object.keys(GALLERY) as GalleryPageId[];

/**
 * The inventory: the 38 components of S04, the app's mark of S05, the two that keep a question in
 * sight of S07, the five of S11, and 5 screen-state pieces, on the page that shows each.
 */
const INVENTORY: Partial<Record<GalleryPageId, readonly string[]>> = {
  structure: [
    'AppMark',
    'TopBar',
    'TabBar',
    'StepHeader',
    'Card',
    'ListRow',
    'Questions',
    'InSight',
  ],
  sheet: ['BottomSheet'],
  dialog: ['Dialog'],
  actions: ['MainButton', 'SecondaryButton', 'TextButton', 'WarningButton'],
  risky: ['RiskyActionSheet'],
  choices: ['ChoiceRow', 'TickRow', 'ShortChips', 'ChoiceSheet', 'SwitchRow'],
  picker: ['SearchPicker'],
  entry: ['TextField', 'MultiLineField', 'NumberField', 'DateField', 'DateOrAgeField'],
  pin: ['OtpField', 'PinPad'],
  question: ['QuestionField'],
  soft_checks: ['SoftCheckSheet'],
  feedback: [
    'StatusPill',
    'Banner',
    'ShortNotice',
    'EmptyState',
    'LoadingShape',
    'Counter',
    'Figure',
  ],
  records: ['ReviewRow', 'MemberCard', 'RecordSummary', 'StateChips', 'RecordComparison'],
  people: ['PhotoOrInitials'],
  map: ['AreaShapes', 'Legend'],
  states: ['LoadingState', 'EmptyState', 'OfflineStrip', 'ErrorState', 'SuccessState'],
};

interface Host {
  readonly type: string;
  readonly props: Readonly<Record<string, unknown>>;
}

/** Everything on the page that can be pressed, filled in or switched. */
const controls = (): Host[] =>
  screen.container.queryAll(
    ({ props }: Host) => typeof props['onClick'] === 'function' || 'onChangeText' in props,
  ) as unknown as Host[];

const spokenNames = () => controls().map(({ props }) => props['accessibilityLabel']);

it('shows all 47 components and the 5 state pieces', () => {
  const { states = [], ...components } = INVENTORY;
  // `Screen`, the scaffold, is what every page stands in; `FormStep` is the Form preview's.
  expect(new Set(['Screen', 'FormStep', ...Object.values(components).flat()]).size).toBe(47);
  expect(states).toHaveLength(5);
});

describe.each(matrix)('in $language, $theme, $textSize, phone at $phoneScale', (cell) => {
  it.each(PAGES)('%s is drawn, named and large enough to press', async (page) => {
    await renderIn(cell, <GalleryPageScreen page={page} onBack={nothing} />);

    for (const name of INVENTORY[page] ?? []) {
      expect(screen.getByTestId(`example-${name}`)).toBeOnTheScreen();
    }
    expect(screen.getByText(translate(cell.language, GALLERY[page].title))).toBeOnTheScreen();
    expect(translate.missing.size).toBe(0);
    expect(screen.queryAllByText('?')).toHaveLength(0);

    expect(controls().length).toBeGreaterThan(0);
    for (const { props } of controls()) {
      expect(props['accessibilityLabel']).toMatch(/\S/);
      const style = StyleSheet.flatten<ViewStyle>(props['style'] as ViewStyle) ?? {};
      expect(style.minHeight).toBeGreaterThanOrEqual(size.touchMin);
      if ('onChangeText' in props) continue;
      expect(props['accessibilityRole']).toBeTruthy();
      expect(style.minWidth).toBeGreaterThanOrEqual(size.touchMin);
    }
  });
});

it('the tab bar has the full width of the phone, as in the app: its words need it at 320', async () => {
  await renderIn({}, <GalleryPageScreen page="structure" onBack={nothing} />);
  let taken = 0;
  for (let one = screen.getByTestId('tab-home').parent; one !== null; one = one.parent) {
    const style = StyleSheet.flatten<ViewStyle>(one.props['style'] as ViewStyle) ?? {};
    for (const side of [style.paddingHorizontal, style.paddingLeft, style.paddingRight]) {
      taken += Number(side ?? 0);
    }
  }
  expect(taken).toBe(0);
});

it.each(PAGES)('%s speaks the language of the member', async (page) => {
  const namesIn = async (language: Language) => {
    const { unmount } = await renderIn(
      { language },
      <GalleryPageScreen page={page} onBack={nothing} />,
    );
    const names = spokenNames();
    await unmount();
    return names;
  };
  const kannada = await namesIn('kn');
  const english = await namesIn('en');
  expect(kannada).toHaveLength(english.length);
  // The keys of the PIN pad and the two names of languages are the same in both.
  const same = kannada.filter((name, at) => name === english[at] && !/^\d$/.test(String(name)));
  expect(same).toEqual([]);
});
