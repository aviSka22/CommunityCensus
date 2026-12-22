import { screen } from '@testing-library/react-native';

import { AppText } from '@/design-system/base/AppText';
import { renderIn } from '@/dev/render';
import type { Counted } from '@/services/entries';

import { HomeView } from './Home';
import type { HomeSlots } from './slots';

jest.mock('expo-router', () => ({ useRouter: () => ({}) }));
jest.mock('@/services/local-store', () => ({ localStore: { subscribe: jest.fn() } }));

const none = () => undefined;
const draw = (counted: Counted, slots: HomeSlots) =>
  renderIn(
    { language: 'en' },
    <HomeView
      counted={counted}
      progress={{ isSending: false, stopped: null }}
      isDeclined={false}
      offline={false}
      onAdd={none}
      onReadAgain={none}
      onSync={none}
      onSignInAgain={none}
      slots={slots}
    />,
  );

/** Everything on the page that has one of these names, from top to bottom. */
const order = (...names: readonly string[]) =>
  screen.container
    .queryAll(({ props }) => names.includes(String(props['testID'])))
    .map(({ props }) => props['testID'] as string)
    .filter((name, at, all) => all.indexOf(name) === at);

const piece = (name: string) => <AppText words={{ text: name }} testID={name} />;
const FILLED: HomeSlots = {
  announcement: piece('announcement'),
  banner: piece('banner'),
  secondButton: piece('second-button'),
};

describe("Home's slots", () => {
  it.each<[string, Counted, string[]]>([
    ['with families', { state: 'ready', all: 3, waiting: 1 }, ['home-count']],
    ['before the first family', { state: 'ready', all: 0, waiting: 0 }, []],
    ['while it reads', { state: 'loading' }, []],
    ['when it could not read', { state: 'error' }, []],
  ])('stand in their places %s', async (_when, counted, content) => {
    await draw(counted, FILLED);
    expect(order('announcement', 'banner', 'home-count', 'add-household', 'second-button')).toEqual(
      ['announcement', 'banner', ...content, 'add-household', 'second-button'],
    );
  });

  it('leave no trace while nothing is in them', async () => {
    await draw({ state: 'ready', all: 3, waiting: 1 }, {});
    const bare = JSON.stringify(screen.toJSON());
    await screen.unmount();
    // A piece that has nothing to say draws nothing, and is not to be seen either.
    const silent = <Silent />;
    await draw(
      { state: 'ready', all: 3, waiting: 1 },
      { announcement: silent, banner: silent, secondButton: silent },
    );
    expect(JSON.stringify(screen.toJSON())).toBe(bare);
  });
});

function Silent() {
  return null;
}
