import { act, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { View } from 'react-native';

import { SECOND_TAP_MS } from '@/design-system/base/second-tap';
import { answer, keptOn, openForm, press, problems } from '@/dev/form-on-phone';
import { pageMoved } from '@/dev/render';
import type { Page } from '@/services/collection';
import { familyOf, HERE, lastSaved, openNewest, THERE } from '@/services/collection/testing';
import { placeOf } from '@/services/places/place';
import { chainOf } from '@/services/places/testing';
import type { PlaceRow } from '@/services/places/types';

jest.mock('expo-router', () => ({
  useRouter: () => ({ dismissTo: () => undefined }),
  usePreventRemove: () => undefined,
}));
jest.mock('expo-network', () => ({
  addNetworkStateListener: () => ({ remove: () => undefined }),
  getNetworkStateAsync: () => Promise.resolve({ isConnected: true }),
}));

/** Time goes on between two taps, also from one test to the next. */
let now = 0;
beforeEach(() => {
  jest.spyOn(performance, 'now').mockImplementation(() => (now += SECOND_TAP_MS));
});
afterEach(() => jest.restoreAllMocks());

const [DISTRICT = HERE, TALUK = HERE, HOBLI = HERE] = chainOf(HERE);
const ITS = [DISTRICT, TALUK, HOBLI, HERE].map(({ names }) => names.en);

interface Row {
  readonly level: string;
}
/** The names in the four rows, from the top. An empty one has none. */
const inRows = () =>
  ['district', 'taluk', 'hobli', 'village'].map((level) => {
    const label = String(screen.getByTestId(`place-${level}`).props['accessibilityLabel']);
    return label.split(', ')[1] ?? null;
  });
/** A household with a village is left on this page, and opened again when the list is this one. */
async function comeBack(at: Page, list: readonly PlaceRow[] | null) {
  const app = await openForm({ at, isFilled: true, family: familyOf(1) });
  await act(async () => {
    await app.flow.close();
    app.world.villages = list;
    await openNewest(app.flow);
  });
  return app;
}
async function choose(place: PlaceRow) {
  for (const { level, id } of chainOf(place)) {
    await press(`place-${level}`);
    await press(`choice-${id}`);
  }
}

/** The rows that the page has moved to since the last look at it. */
const looked = () => View.prototype.measureLayout as jest.Mock;
const inSight = () => {
  const rows = looked().mock.contexts as { props: { children: ReactElement<Row> } }[];
  return rows.map(({ props }) => props.children.props.level);
};

it('is changed from Review beginning with its first row', async () => {
  await openForm({ at: 'review', isFilled: true, family: familyOf(1) });
  looked().mockClear();
  await press('review-place');
  await pageMoved();
  expect(inRows()).toEqual(ITS);
  expect(inSight()).toEqual(['district']);
});

describe('a village that is not offered any more', () => {
  const GONE = 'The place chosen before is no longer in the list. Please choose again.';

  it.each([
    ['it was retired', { ...HERE, isRetired: true }, ITS.with(3, '')],
    ['it has left the list', HOBLI, ITS.with(3, '')],
    ['its hobli has left it too', TALUK, [ITS[0], ITS[1], '', '']],
    ['its taluk has left it too', DISTRICT, [ITS[0], '', '', '']],
    ['its district has left it too', THERE, ['', '', '', '']],
  ])('has an empty row that says why, and holds Next and Save: %s', async (_how, still, names) => {
    const left = names.map((name) => name || null);
    const { store, phone } = await comeBack('review', [still, THERE]);
    expect(screen.getByTestId('review-place')).toHaveTextContent(/Not answered/);
    await press('save');
    for (let time = 0; time < 2; time += 1) {
      expect(screen.getByTestId('step-place')).toBeOnTheScreen();
      expect(inRows()).toEqual(left);
      expect(problems()).toEqual([GONE]);
      await press('next');
    }
    expect(await store.listRecords()).toEqual([]);
    const { drafts } = await keptOn(phone);
    expect(drafts).toMatchObject([{ place: JSON.stringify(placeOf(HERE)) }]);

    await choose(THERE);
    expect(problems()).toEqual([]);
    await press('next');
    await press('save');
    expect((await lastSaved(store)).place).toEqual(placeOf(THERE));
  });

  it('is told of as soon as the page opens, at its row, and by no other text after Next', async () => {
    looked().mockClear();
    await comeBack('place', [HOBLI, THERE]);
    expect(screen.getByTestId('step-place')).toBeOnTheScreen();
    expect(problems()).toEqual([GONE]);
    await pageMoved();
    expect(inSight()).toEqual(['village']);
    await press('next');
    expect(problems()).toEqual([GONE]);
    await pageMoved();
    expect(inSight()).toEqual(['village', 'village']);
    // The first row that is empty has moved up, and nothing of the old place is left.
    const [district = THERE] = chainOf(THERE);
    await press('place-district');
    await press(`choice-${district.id}`);
    expect(inRows()).toEqual([district.names.en, null, null, null]);
    expect(problems()).toEqual([]);
    await press('next');
    expect(problems()).toEqual(['Choose the place of the family.']);
  });
});

describe('a list of places that cannot be opened', () => {
  it('is said on the Place page, and the village stands there once it can be', async () => {
    const { world } = await comeBack('place', null);
    expect(screen.getByTestId('state-error')).toHaveTextContent(
      /^Could not open the place list\.Your answers are safe\./,
    );
    expect(screen.queryByTestId('next')).toBeNull();
    await press('retry');
    expect(screen.getByTestId('state-error')).toBeOnTheScreen();
    world.villages = [HERE, THERE];
    await press('retry');
    expect(screen.queryByTestId('state-error')).toBeNull();
    expect(inRows()).toEqual(ITS);
    await press('next');
    expect(screen.getByTestId('step-household')).toBeOnTheScreen();
  });

  it('is said where the village of a family that does not agree is asked for, and before that nowhere', async () => {
    const { world } = await comeBack('review', null);
    await press('review-consent_count');
    await answer('consent_count', 'no');
    expect(screen.queryByTestId('state-error')).toBeNull();
    await press('next');
    expect(screen.getByTestId('declined')).toBeOnTheScreen();
    // This family said No, so no answer of theirs is kept that could be safe.
    expect(screen.getByTestId('state-error')).toHaveTextContent(
      /^Could not open the place list\.Nothing was changed\./,
    );
    expect(screen.queryByTestId('confirm')).toBeNull();
    world.villages = [HERE, THERE];
    await press('retry');
    expect(screen.getByTestId('village')).toHaveTextContent(HERE.names.en);
    expect(screen.getByTestId('confirm')).toBeOnTheScreen();
  });
});
