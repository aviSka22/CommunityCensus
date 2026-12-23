import { act, screen } from '@testing-library/react-native';

import { SECOND_TAP_MS } from '@/design-system/base/second-tap';
import {
  answer,
  chosen,
  field,
  fillCard,
  openForm,
  press,
  problems,
  write,
} from '@/dev/form-on-phone';
import { familyOf, fillUpTo, lastSaved } from '@/services/collection/testing';
import { buildView, optionsOf } from '@/services/form-engine';
import { ALL_TYPES, question, VERSION_1 } from '@/services/form-engine/testing';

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

const ONE = familyOf(1);
const step = () => screen.getByTestId(/^step-(?!progress|help)/).props['testID'] as string;
/** The questions of the page, in its order. */
const asked = () =>
  screen
    .queryAllByTestId(/^field-/)
    .map(({ props }) => String(props['testID']).replace('field-', ''));

describe('the questions about the family', () => {
  it('stand on one page, the optional ones last, and nothing is chosen in advance', async () => {
    await openForm({ at: 'household' });
    expect(asked()).toEqual([
      ...['sub_community', 'head_name', 'mobile', 'ration_card'],
      ...['income_band', 'house_ownership', 'house_type', 'land'],
    ]);
    expect(chosen()).toEqual([]);
    expect(screen.getByTestId('step-progress')).toHaveTextContent('Step 3 of 5');
  });

  it('list the sub-communities as large rows, the one used last first', async () => {
    const app = await openForm({ at: 'household', family: ONE });
    const rows = () =>
      field('sub_community')
        .getAllByRole('radio')
        .map(({ props }) => String(props['testID']).replace('choice-', ''));
    const all = optionsOf(VERSION_1, question(VERSION_1, 'sub_community')).map(({ code }) => code);
    expect(all).toHaveLength(27);
    expect(rows()).toEqual(all);
    await act(() => fillUpTo(app, 'review', ONE));
    await press('save');
    await press('add-next');
    await act(() => fillUpTo(app, 'household', ONE));
    expect(rows()).toEqual(['sc04', ...all.filter((code) => code !== 'sc04')]);
    // It stands first and is not chosen: a family is asked.
    expect(chosen()).toEqual([]);
  });

  it('ask for the name of another sub-community, which holds Next while it is empty', async () => {
    const { store } = await openForm({ at: 'household', family: ONE });
    await answer('sub_community', 'other');
    expect(asked().slice(0, 2)).toEqual(['sub_community', 'sub_community_other']);
    await write('field-head_name', String(ONE.household['head_name']));
    await write('field-mobile', String(ONE.household['mobile']));
    await answer('ration_card', 'bpl');
    for (const nothing of ['', '   ']) {
      await write('field-sub_community_other', nothing);
      await press('next');
      expect(step()).toBe('step-household');
      expect(problems()).toEqual(['This answer is needed.']);
    }
    await write('field-sub_community_other', ' ಹೊಸ  ಹೆಸರು ');
    await press('next');
    await fillCard(ONE.people[0] ?? {});
    await press('next');
    await press('next');
    await press('save');
    expect((await lastSaved(store)).answers).toMatchObject({
      sub_community: 'other',
      sub_community_other: 'ಹೊಸ ಹೆಸರು',
    });
  });
});

describe('what the data team added', () => {
  it('has a page of its own after them, in the same step, with its questions alone', async () => {
    const { store } = await openForm({ at: 'added', family: ONE, definition: ALL_TYPES });
    expect(screen.getByTestId('step-progress')).toHaveTextContent('Step 3 of 5');
    expect(asked()).toEqual(['q002', 'q003', 'q001', 'q005', 'q006']);
    await press('next');
    expect(problems()).toEqual(['This answer is needed.', 'This answer is needed.']);
    await answer('q002', 'none');
    // Without a vehicle nobody asks how many.
    expect(asked()).toEqual(['q002', 'q001', 'q005', 'q006']);
    await answer('q006', 'yes');
    await press('next');
    expect(step()).toBe('step-members');
    // One about a person stands on that person's card, and those that may stay open come last.
    expect(asked()).toEqual(['name', 'relation', 'birth', 'q007', 'own_mobile']);
    await fillCard({ birth: { age: 52 }, q007: 'no' });
    await press('next');
    await press('next');
    const lines = screen
      .queryAllByTestId(/^review-/)
      .map(({ props }) => String(props['testID']).replace('review-', ''));
    expect(lines.slice(lines.indexOf('mobile') + 1, lines.indexOf('1-name'))).toEqual([
      ...['q002', 'q001', 'q005', 'q006'],
    ]);
    await press('review-q006');
    expect(step()).toBe('step-added');
    await press('next');
    await press('save');
    const { answers, persons } = await lastSaved(store);
    expect(answers).toMatchObject({ q002: ['none'], q006: 'yes', q001: null });
    expect(persons[0]?.answers).toMatchObject({ q007: 'no' });
  });

  it('has none in version 1, and the people follow', async () => {
    const app = await openForm({ at: 'household', family: ONE });
    await act(() => fillUpTo(app, 'members', ONE));
    expect(step()).toBe('step-members');
    await press('back');
    expect(step()).toBe('step-household');
  });
});

it('no step of any form asks an optional question before a mandatory one', () => {
  for (const form of [VERSION_1, ALL_TYPES]) {
    const persons = [{ id: 'p1', answers: { birth: { age: 20 }, studying: 'yes', q007: 'yes' } }];
    const given = { answers: { sub_community: 'other', q006: 'yes' }, persons };
    const { steps, members } = buildView(form, given, '2027-03-08');
    const pages = [...steps, ...members].map(({ questions }) =>
      questions.map(({ mandatory }) => Number(mandatory)),
    );
    expect(pages.flat()).toContain(0);
    for (const page of pages) expect(page).toEqual([...page].sort((a, b) => b - a));
  }
});
