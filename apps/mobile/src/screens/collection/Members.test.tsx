import { screen, within } from '@testing-library/react-native';

import { SECOND_TAP_MS } from '@/design-system/base/second-tap';
import {
  answer,
  chosen,
  field,
  fillCard,
  giveCard,
  openForm,
  option,
  pick,
  press,
  problems,
  setFull,
  write,
} from '@/dev/form-on-phone';
import { familyOf, lastSaved } from '@/services/collection/testing';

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

const heads = () => screen.queryAllByTestId(/^card-\d+-head$/);
const nameOf = (card: number) =>
  String(screen.getByTestId(`card-${card}-head`).props['accessibilityLabel']);
const openCards = () =>
  heads()
    .filter(({ props }) => (props['accessibilityState'] as { expanded: boolean }).expanded)
    .map(({ props }) => Number(String(props['testID']).split('-')[1]));
/** The first picture of a card. A screen reader hears a word in its place. */
const iconOf = (card: number) =>
  within(screen.getByTestId(`card-${card}-head`)).getAllByTestId(/^icon-/, {
    includeHiddenElements: true,
  })[0]?.props['testID'] as string;
const count = () => screen.getByTestId('people-count').props['value'] as string;
/** The questions of the card that stands open. */
const asked = () =>
  screen
    .queryAllByTestId(/^field-/)
    .map(({ props }) => String(props['testID']).replace('field-', ''));

const FIVE = familyOf(5);
const NAMES = FIVE.people.map(({ name }) => String(name ?? FIVE.household['head_name']));
const [HEAD, SECOND, THIRD] = NAMES;

describe('how many people there are', () => {
  it('is asked first, and nobody has said it when the page opens', async () => {
    await openForm({ at: 'members' });
    expect(count()).toBe('');
    // The head stands there from the step before, and their card is open.
    expect(nameOf(1)).toBe(`${HEAD}, Head of the family, not complete yet`);
    expect(openCards()).toEqual([1]);
  });

  it.each([1, 5, 16])('makes that many cards: %i', async (size) => {
    const { flow } = await openForm({ at: 'members' });
    await write('people-count', String(size));
    expect(heads()).toHaveLength(size);
    expect(flow.state().persons).toHaveLength(size);
    expect(count()).toBe(String(size));
    if (size > 1) expect(nameOf(size)).toBe(`Person ${size}, not complete yet`);
    expect(openCards()).toEqual([1]);
  });

  it('takes only cards from the end that nobody has touched when it is lowered', async () => {
    const { flow } = await openForm({ at: 'members' });
    await write('people-count', '5');
    for (const card of [2, 3]) {
      await press(`card-${card}-head`);
      await write('field-name', NAMES[card - 1] ?? '');
    }
    // What the form chose in advance is no entry: it stands on the two that go.
    expect(flow.state().persons[4]?.answers).toEqual({ lives_where: 'here' });
    await write('people-count', '2');
    expect(heads()).toHaveLength(3);
    expect(count()).toBe('3');
    expect(screen.getByTestId('people-stay')).toHaveTextContent(
      /^Whoever you have written about stays here\./,
    );
    expect([nameOf(2), nameOf(3)]).toEqual([
      `${SECOND}, not complete yet`,
      `${THIRD}, not complete yet`,
    ]);
    // It is not said any longer than it is so.
    await write('people-count', '4');
    expect(screen.queryByTestId('people-stay')).toBeNull();
    await write('people-count', '3');
    expect(heads()).toHaveLength(3);
    expect(screen.queryByTestId('people-stay')).toBeNull();
  });

  it('counts whoever is added by the button, and can be 99 and no more', async () => {
    await openForm({ at: 'members' });
    await write('people-count', '2');
    await press('add-person');
    expect(heads()).toHaveLength(3);
    expect(count()).toBe('3');
    expect(openCards()).toEqual([3]);
    await write('people-count', '99');
    expect(heads()).toHaveLength(99);
    expect(screen.queryByTestId('add-person')).toBeNull();
  });

  it('is not taken away by a field that is emptied', async () => {
    await openForm({ at: 'members' });
    await write('people-count', '3');
    await write('people-count', '');
    expect(heads()).toHaveLength(3);
    expect(count()).toBe('3');
  });
});

describe('the cards', () => {
  it('stand open one at a time, and fold on a tap', async () => {
    await openForm({ at: 'members' });
    await write('people-count', '3');
    expect(asked()).toContain('name');
    await press('card-3-head');
    expect(openCards()).toEqual([3]);
    expect(screen.getAllByTestId('field-name')).toHaveLength(1);
    await press('card-3-head');
    expect(openCards()).toEqual([]);
    expect(asked()).toEqual([]);
  });

  it('fold to one line with a tick when nothing is missing, and open again', async () => {
    await openForm({ at: 'members' });
    await write('people-count', '2');
    expect(iconOf(1)).toBe('icon-edit');
    await fillCard(FIVE.people[0] ?? {});
    // The mobile number that may stay open comes last, so the card stays open until it is left.
    expect(openCards()).toEqual([1]);
    await press('card-2-head');
    expect(nameOf(1)).toBe(`${HEAD}, Head of the family, 52 years, complete`);
    expect(iconOf(1)).toBe('icon-success');
    await press('card-1-head');
    expect(openCards()).toEqual([1]);
    expect(screen.getByTestId('field-name')).toHaveDisplayValue(HEAD ?? '');
  });

  it('are led to by Next: the first one with something open is opened, and says what', async () => {
    await openForm({ at: 'members' });
    await write('people-count', '2');
    await fillCard(FIVE.people[0] ?? {});
    await press('next');
    expect(screen.getByTestId('step-members')).toBeOnTheScreen();
    expect(openCards()).toEqual([2]);
    expect(problems()).toEqual(Array.from({ length: 4 }, () => 'This answer is needed.'));
    await fillCard({ name: SECOND ?? '', ...FIVE.people[1] });
    await press('next');
    expect(screen.getByTestId('step-respondent')).toBeOnTheScreen();
  });

  it('ask what is asked at that age, as soon as it is known', async () => {
    await openForm({ at: 'members' });
    await write('people-count', '2');
    await press('card-2-head');
    const always = ['name', 'relation', 'gender', 'birth', 'lives_where'];
    const askedAt = async (age: string) => {
      await write('age', age);
      return asked().filter((code) => !always.includes(code));
    };
    expect(asked()).toEqual([...always, 'own_mobile']);
    expect(await askedAt('2')).toEqual(['own_mobile']);
    expect(await askedAt('4')).toEqual(['studying', 'own_mobile']);
    expect(await askedAt('10')).toEqual(['education', 'studying', 'own_mobile']);
    await answer('studying', 'yes');
    expect(asked()).toEqual([...always, 'education', 'studying', 'study_class', 'own_mobile']);
    expect(await askedAt('40')).toEqual(['marital_status', 'education', 'work', 'own_mobile']);
  });

  it.each([
    ['en', 'Remove', 'What you wrote about this person will be erased.', 'Remove this person'],
    ['kn', 'ತೆಗೆಯಬೇಕೇ?', 'ಇವರ ಬಗ್ಗೆ ನೀವು ಬರೆದದ್ದು ಅಳಿಸಿಹೋಗುತ್ತದೆ.', 'ಇವರನ್ನು ತೆಗೆದುಹಾಕಿ'],
  ] as const)(
    'go by Remove, after a question that names the person, in %s',
    async (language, word, body, button) => {
      const { flow } = await openForm({ at: 'members', language });
      await write('people-count', '3');
      await press('card-2-head');
      await write('field-name', SECOND ?? '');
      expect(screen.getByTestId('remove-2')).toHaveAccessibleName(`${button}, ${SECOND}`);
      await press('remove-2');
      const question = within(screen.getByTestId('remove-question'));
      expect(question.getByRole('header')).toHaveTextContent(new RegExp(SECOND ?? ''));
      expect(question.getByRole('header')).toHaveTextContent(new RegExp(word.replace('?', '\\?')));
      expect(question.getByText(body)).toBeOnTheScreen();
      await press('cancel');
      expect(screen.queryByTestId('remove-question')).toBeNull();
      expect(flow.state().persons).toHaveLength(3);
      await press('remove-2');
      await press('remove');
      expect(flow.state().persons).toHaveLength(2);
      expect(count()).toBe('2');
      expect([nameOf(1), nameOf(2)].join()).not.toContain(SECOND);
    },
  );

  it('say a name as it will be saved, and the field as it was typed', async () => {
    await openForm({ at: 'members' });
    await write('people-count', '2');
    await press('card-2-head');
    const typed = ` ${SECOND}   ${THIRD} `;
    await write('field-name', typed);
    expect(nameOf(2)).toBe(`${SECOND} ${THIRD}, not complete yet`);
    expect(screen.getByTestId('field-name').props['value']).toBe(typed);
  });

  it('stand as they were when the phone could not keep an answer, and then can', async () => {
    const { phone, store } = await openForm({ at: 'members' });
    await write('people-count', '3');
    await press('card-2-head');
    setFull(phone, true);
    await write('field-name', SECOND ?? '');
    expect(screen.getByTestId('state-error')).toHaveTextContent(
      /^This phone is full\.Your earlier answers are safe\./,
    );
    expect(screen.queryByTestId('next')).toBeNull();
    setFull(phone, false);
    await press('retry');
    expect([count(), openCards()]).toEqual(['3', [2]]);
    expect(screen.getByTestId('field-name')).toHaveDisplayValue(SECOND ?? '');
    const [draft] = await store.listDrafts();
    expect(draft?.persons[1]?.answers['name']).toBe(SECOND);
  });

  it('are read from top to bottom, each with a name', async () => {
    await openForm({ at: 'members' });
    await write('people-count', '2');
    await press('card-2-head');
    await write('field-name', SECOND ?? '');
    const names = screen.container
      .queryAll(({ props }) => typeof props['onClick'] === 'function' || 'onChangeText' in props)
      .map(({ props }) => String(props['accessibilityLabel']));
    expect(names).toEqual([
      ...['Back', 'Help', 'Location, Off', 'How many people in the family?'],
      `${HEAD}, Head of the family, not complete yet`,
      `${SECOND}, not complete yet`,
      ...['Name', 'Relation to the head of the family', 'Female', 'Male', 'Other'],
      ...['Age in years', 'Day', 'Month', 'Year'],
      ...['Here, with the family', 'Elsewhere in Karnataka', 'Outside Karnataka'],
      ...['Own mobile number', `Remove this person, ${SECOND}`],
      ...['Add one more person', 'Next'],
    ]);
  });
});

describe('the head', () => {
  it('is typed once, and a change in either place shows in the other and in the bytes', async () => {
    const { flow, store } = await openForm({ at: 'household', family: familyOf(1) });
    await answer('sub_community', 'sc04');
    await write('field-head_name', HEAD ?? '');
    await write('field-mobile', String(FIVE.household['mobile']));
    await answer('ration_card', 'bpl');
    await press('next');
    expect(screen.getByTestId('field-name')).toHaveDisplayValue(HEAD ?? '');
    await write('field-name', `${HEAD} ${SECOND}`);
    await press('back');
    expect(screen.getByTestId('field-head_name')).toHaveDisplayValue(`${HEAD} ${SECOND}`);
    await write('field-head_name', SECOND ?? '');
    await press('next');
    expect(screen.getByTestId('field-name')).toHaveDisplayValue(SECOND ?? '');
    await fillCard(FIVE.people[0] ?? {});
    await press('next');
    await press('next');
    await press('save');
    expect(flow.state().stage).toBe('saved');
    const { answers, persons } = await lastSaved(store);
    expect([answers['head_name'], persons[0]?.answers['name']]).toEqual([SECOND, SECOND]);
  });

  it('stays the head, and nobody else can be', async () => {
    await openForm({ at: 'members' });
    await write('people-count', '2');
    const offered = () =>
      screen
        .getAllByRole('radio')
        .map(({ props }) => String(props['testID']).replace('choice-', ''))
        .filter((id) => ['head', 'spouse', 'son', 'daughter', 'not_related'].includes(id));
    expect(screen.queryByTestId('remove-1')).toBeNull();
    await press('field-relation');
    expect(offered()).toEqual(['head']);
    await press('choice-head');
    await press('card-2-head');
    await press('field-relation');
    expect(offered()).toEqual(['spouse', 'son', 'daughter', 'not_related']);
  });
});

describe('what is chosen in advance', () => {
  it('is the gender that the relation says, and living here; and nothing else', async () => {
    await openForm({ at: 'members' });
    await write('people-count', '2');
    await press('card-2-head');
    expect(chosen()).toEqual(['here']);
    await pick('relation', 'spouse');
    expect(chosen()).toEqual(['here']);
    await pick('relation', 'daughter');
    expect(chosen()).toEqual(['female', 'here']);
    await pick('relation', 'grandson');
    expect(chosen()).toEqual(['male', 'here']);
    await write('age', '20');
    // Marital status and studying have come up, with nothing chosen.
    expect(field('marital_status').getAllByRole('radio')).toHaveLength(5);
    expect(chosen()).toEqual(['male', 'here']);
  });

  it('changes with one tap, and stays as the member left it', async () => {
    await openForm({ at: 'members' });
    await write('people-count', '2');
    await press('card-2-head');
    await pick('relation', 'daughter');
    await answer('gender', 'other');
    await answer('lives_where', 'outside_karnataka');
    expect(chosen()).toEqual(['other', 'outside_karnataka']);
    await pick('relation', 'son');
    expect(option('gender', 'other')).toBeChecked();
    expect(chosen()).toEqual(['other', 'outside_karnataka']);
  });
});

describe('a family', () => {
  it.each([1, 5, 16])('of %i stands on Review and in the bytes as it was left', async (size) => {
    const family = familyOf(size);
    const name = 'ಎಂ. ಹೊಸಬರು';
    const { flow, store } = await openForm({ at: 'members', family, isFilled: size > 1 });
    if (size === 1) await fillCard(family.people[0] ?? {});
    else {
      expect(heads()).toHaveLength(size);
      expect(heads().every((_, at) => nameOf(at + 1).endsWith(', complete'))).toBe(true);
      // One is taken out, another comes in, and one is changed.
      await press(`card-${size}-head`);
      await press(`remove-${size}`);
      await press('remove');
      await press('add-person');
      await write('field-name', name);
      const newest = flow.state().persons.at(-1)?.id ?? '';
      await giveCard(flow, newest, { ...FIVE.people[2], name, relation: 'sister' });
      await press('card-2-head');
      await write('age', '49');
    }
    const names = flow.state().persons.map(({ answers }) => answers['name']);
    expect(names).toHaveLength(size);
    await press('next');
    if (size > 15) await press('continue-anyway');
    await press('next');
    const review = within(screen.getByTestId('step-review'));
    const titles = review.getAllByRole('header').map(({ children }) => children[0]);
    expect(titles.filter((title) => names.includes(String(title)))).toEqual(names);
    await press('save');
    const { persons } = await lastSaved(store);
    expect(persons.map(({ answers }) => answers['name'])).toEqual(names);
    if (size === 1) return;
    expect(names).not.toContain(family.people.at(-1)?.['name']);
    expect(persons.at(-1)?.answers).toMatchObject({ name, relation: 'sister', gender: 'female' });
    expect(persons[1]?.answers['birth']).toEqual({ age: 49 });
  });
});
