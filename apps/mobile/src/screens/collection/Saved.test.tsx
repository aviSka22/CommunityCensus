import { act, screen, within } from '@testing-library/react-native';
import { ScrollView, View } from 'react-native';

import { SECOND_TAP_MS } from '@/design-system/base/second-tap';
import { answer, chosen, draw, openForm, press, tap } from '@/dev/form-on-phone';
import { pageMoved, renderIn, type Cell } from '@/dev/render';
import { familyOf, fillUpTo, HERE, lastSaved, quiet, THERE } from '@/services/collection/testing';
import { placeOf } from '@/services/places/place';

import { SavedView, type SavedViewProps } from './Saved';

jest.mock('expo-router', () => ({
  useRouter: () => ({ dismissTo: () => undefined }),
  usePreventRemove: () => undefined,
}));
let mockConnected = true;
jest.mock('expo-network', () => ({
  addNetworkStateListener: () => ({ remove: () => undefined }),
  getNetworkStateAsync: () => Promise.resolve({ isConnected: mockConnected }),
}));

/** Time goes on between two taps, also from one test to the next. */
let now = 0;
beforeEach(() => {
  mockConnected = true;
  jest.spyOn(performance, 'now').mockImplementation(() => (now += SECOND_TAP_MS));
});
afterEach(() => jest.restoreAllMocks());

const ONE = familyOf(1);
/** The page by itself. */
const drawSaved = (cell: Partial<Cell>, saved: Partial<SavedViewProps>) => {
  const none = () => undefined;
  const given = {
    ...{ saved: { reference: 'K7FM-0001', ownCount: 1 }, offline: false, tooOld: undefined },
    ...saved,
  };
  return renderIn(
    { language: 'en', ...cell },
    <SavedView onNext={none} onDone={none} {...given} />,
  );
};

describe('Saved', () => {
  it.each([
    ['en', 'Saved on this phone', 'Thank you', 'You have added 1 family', 'Add next household'],
    ['kn', 'ಈ ಫೋನ್‌ನಲ್ಲಿ ಉಳಿಸಲಾಗಿದೆ', 'ಧನ್ಯವಾದಗಳು', 'ನೀವು 1 ಕುಟುಂಬ ಸೇರಿಸಿದ್ದೀರಿ', 'ಮುಂದಿನ ಕುಟುಂಬ ಸೇರಿಸಿ'],
  ] as const)(
    'shows the tick, a thank-you, the own count and the reference, in %s',
    async (language, title, thanks, count, next) => {
      const { store } = await openForm({ at: 'review', family: ONE, language });
      await press('save');
      expect(screen.getByTestId('icon-success', { includeHiddenElements: true })).toBeTruthy();
      for (const words of [title, thanks, count]) expect(screen.getByText(words)).toBeOnTheScreen();
      const [saved] = await store.listRecords();
      expect(screen.getByTestId('reference')).toHaveTextContent(saved?.reference ?? 'none');
      expect(screen.getByTestId('add-next')).toHaveAccessibleName(next);
      // Nothing here changes the household or takes it away.
      expect(screen.getAllByRole('button')).toHaveLength(3);
      expect(screen.queryByTestId('state-offline')).toBeNull();
    },
  );

  it('says without a network that the household will be sent', async () => {
    mockConnected = false;
    await openForm({ at: 'review', family: ONE });
    await press('save');
    expect(screen.getByTestId('state-offline')).toBeOnTheScreen();
    expect(screen.getByText('It will be sent when there is network.')).toBeOnTheScreen();
  });

  it('leads to a new form with the same place, and with nothing else', async () => {
    const app = await openForm({ at: 'place', family: ONE });
    app.flow.choosePlace(THERE);
    await act(() => fillUpTo(app, 'review', ONE));
    await press('save');
    await press('add-next');
    expect(screen.getByTestId('step-meeting')).toBeOnTheScreen();
    expect(chosen()).toEqual([]);
    expect(app.flow.state()).toMatchObject({ place: THERE, persons: [] });
    expect(THERE).not.toEqual(HERE);
    await press('choice-yes');
    await press('next');
    await answer('consent_count', 'yes');
    await answer('consent_contact', 'yes');
    await press('next');
    expect(screen.getByTestId('place-village')).toHaveTextContent(new RegExp(THERE.names.en));
    await act(() => fillUpTo(app, 'review', ONE));
    await press('save');
    expect((await lastSaved(app.store)).place).toEqual(placeOf(THERE));
  });

  it('counts one more after each of five saves', async () => {
    const app = await openForm({ at: 'review', family: ONE });
    for (let count = 1; count <= 5; count += 1) {
      await press('save');
      expect(
        screen.getByText(
          count === 1 ? 'You have added 1 family' : `You have added ${count} families`,
        ),
      ).toBeOnTheScreen();
      expect(await app.store.listRecords()).toHaveLength(count);
      // The next one is filled in without its pages, which other tests look at.
      await screen.unmount();
      await app.flow.startNew();
      await fillUpTo(app, 'review', ONE);
      await draw(app);
    }
  });

  it('is one household after two taps on Save, however fast', async () => {
    const { flow, store } = await openForm({ at: 'review', family: ONE });
    await act(async () => {
      await Promise.all([flow.save(), flow.save()]);
      await quiet();
    });
    expect(await store.listRecords()).toHaveLength(1);
    expect(screen.getByTestId('saved')).toBeOnTheScreen();
  });

  it('offers no next household with an app that is too old, and says why after the good news', async () => {
    const [onUpdate, onDone] = [jest.fn(), jest.fn()];
    await drawSaved({}, { tooOld: { onUpdate }, onDone });
    const said = screen.container
      .queryAll(({ props }) => /^state-/.test(String(props['testID'])))
      .map(({ props }) => props['testID'] as string);
    expect(said).toEqual(['state-success', 'state-too-old']);
    expect(screen.queryByTestId('add-next')).toBeNull();
    await press('done');
    expect(onDone).toHaveBeenCalledTimes(1);
    await tap(within(screen.getByTestId('state-too-old')).getByRole('button'));
    expect(onUpdate).toHaveBeenCalledTimes(1);
  });

  it('says nothing of a count that could not be read, and that the household is safe', async () => {
    await drawSaved({}, { saved: { reference: 'K7FM-0001', ownCount: null } });
    expect(screen.getByText('Saved on this phone')).toBeOnTheScreen();
    expect(screen.queryByText(/^You have added/)).toBeNull();
  });

  it.each([
    { size: 'the largest in-app size', phoneScale: 1, moves: 0 },
    { size: '200 percent', phoneScale: 2, moves: 1 },
  ])('opens on its own words, below the strip, at $size', async ({ phoneScale, moves }) => {
    // Nothing is laid out in a test, so the words are told where they stand. Where exactly the
    // page goes from there is the business of its frame.
    const measureLayout = View.prototype.measureLayout as jest.Mock;
    measureLayout.mockImplementation((_page, tell: (x: number, y: number) => void) => tell(0, 500));
    const scrollTo = ScrollView.prototype.scrollTo as jest.Mock;
    scrollTo.mockClear();
    await drawSaved({ textSize: 'extraLarge', phoneScale }, { offline: true });
    await pageMoved();
    expect(scrollTo).toHaveBeenCalledTimes(moves);
  });
});
