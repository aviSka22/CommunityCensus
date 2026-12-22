import { screen, within } from '@testing-library/react-native';

import { SECOND_TAP_MS } from '@/design-system/base/second-tap';
import {
  answer,
  chosen,
  field,
  fillCard,
  openForm,
  option,
  pick,
  press,
  problems,
  write,
} from '@/dev/form-on-phone';
import { familyOf, lastSaved, type Family } from '@/services/collection/testing';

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

/** Who is offered, in words. */
const offered = () =>
  field('respondent')
    .getAllByRole('radio')
    .map(({ props }) => String(props['accessibilityLabel']));

const FIVE = familyOf(5);
const NAMES = FIVE.people.map(({ name }) => String(name ?? FIVE.household['head_name']));
const [HEAD, WIFE, DAUGHTER, , MOTHER] = NAMES;

/** Two children who are alone. */
const CHILDREN: Family = {
  household: FIVE.household,
  people: [
    {
      ...{ gender: 'male', birth: { age: 17 }, education: 'sslc' },
      ...{ studying: 'yes', study_class: 'class_09', work: 'student' },
    },
    { name: DAUGHTER ?? '', relation: 'sister', birth: { age: 5 }, studying: 'no' },
  ],
};

describe('who is answering', () => {
  it.each([
    ['en', 'Head of the family', 'Husband or wife', 'Daughter', 'Mother'],
    ['kn', 'ಕುಟುಂಬದ ಮುಖ್ಯಸ್ಥರು', 'ಗಂಡ ಅಥವಾ ಹೆಂಡತಿ', 'ಮಗಳು', 'ತಾಯಿ'],
  ] as const)(
    'is one of those of 18 or over, by name and relation, in %s',
    async (language, head, wife, daughter, mother) => {
      await openForm({ at: 'respondent', language });
      // The son is 14.
      expect(offered()).toEqual([
        `${HEAD}, ${head}`,
        `${WIFE}, ${wife}`,
        `${DAUGHTER}, ${daughter}`,
        `${MOTHER}, ${mother}`,
      ]);
    },
  );

  it('is the head until somebody else is tapped, and the bytes hold that person', async () => {
    const { flow, store } = await openForm({ at: 'respondent' });
    const [head, wife] = flow.state().persons.map(({ id }) => id);
    expect(chosen()).toEqual([head]);
    await answer('respondent', wife ?? '');
    expect(chosen()).toEqual([wife]);
    await press('next');
    await press('save');
    const { answers, persons } = await lastSaved(store);
    expect(answers['respondent']).toBe(wife);
    expect(persons.find(({ id }) => id === wife)?.answers['name']).toBe(WIFE);
  });

  it('is asked again when that person has gone, or is no grown-up after all', async () => {
    const { flow } = await openForm({ at: 'respondent' });
    const [head, wife, daughter] = flow.state().persons.map(({ id }) => id);
    await answer('respondent', wife ?? '');
    await press('back');
    await press('card-2-head');
    await press('remove-2');
    await press('remove');
    await press('next');
    // With nobody chosen the head answers again, as at first.
    expect(chosen()).toEqual([head]);
    expect(offered()).toHaveLength(3);
    await answer('respondent', daughter ?? '');
    await press('back');
    await press('card-2-head');
    await write('age', '12');
    await pick('education', 'primary');
    await press('next');
    expect(offered()).toEqual([`${HEAD}, Head of the family`, `${MOTHER}, Mother`]);
    expect(chosen()).toEqual([head]);
  });

  it('is anyone where nobody is 18, has to be said, and the record carries a flag', async () => {
    const { flow, store } = await openForm({ at: 'members', family: CHILDREN });
    await write('people-count', '2');
    const [boy = {}, girl = {}] = CHILDREN.people;
    await fillCard(boy);
    await press('card-2-head');
    await fillCard(girl);
    const { persons } = flow.state();
    await press('next');
    // The head is a child, which is worth a second look and never keeps anyone from going on.
    expect(screen.getByTestId('soft-head_under_18')).toHaveTextContent(
      'The head of the family is under 18.',
    );
    await press('continue-anyway');
    expect(offered()).toEqual([`${HEAD}, Head of the family`, `${DAUGHTER}, Sister`]);
    expect(chosen()).toEqual([]);
    await press('next');
    expect(screen.getByTestId('step-respondent')).toBeOnTheScreen();
    expect(problems()).toEqual(['This answer is needed.']);
    await answer('respondent', persons[1]?.id ?? '');
    expect(problems()).toEqual([]);
    await press('next');
    await press('save');
    const saved = await lastSaved(store);
    expect(saved.answers['respondent']).toBe(persons[1]?.id);
    expect(saved.flags).toEqual(['head_under_18']);
  });

  it('is found by name in a family with more than seven grown-ups', async () => {
    const family: Family = {
      ...FIVE,
      people: [
        ...FIVE.people,
        ...['ಎ. ಅಜ್ಜ', 'ಬಿ. ಅಜ್ಜಿ', 'ಸಿ. ಚಿಕ್ಕಪ್ಪ', 'ಡಿ. ಚಿಕ್ಕಮ್ಮ'].map((name) => ({
          ...{ ...FIVE.people[1], name },
          relation: 'other_relative',
        })),
      ],
    };
    const { flow } = await openForm({ at: 'respondent', family });
    expect(screen.getByTestId('field-respondent')).toHaveAccessibleName(
      `Who is answering?, ${HEAD}, Head of the family`,
    );
    await press('field-respondent');
    // The one child of the ten people is not in the list.
    expect(screen.getAllByRole('radio')).toHaveLength(8);
    await write('picker-search', 'ಚಿಕ್ಕ');
    expect(
      screen.getAllByRole('radio').map(({ props }) => String(props['accessibilityLabel'])),
    ).toEqual(['ಸಿ. ಚಿಕ್ಕಪ್ಪ, Another relative', 'ಡಿ. ಚಿಕ್ಕಮ್ಮ, Another relative']);
    const { id = '' } = flow.state().persons.at(-1) ?? {};
    await press(`choice-${id}`);
    expect(screen.getByTestId('field-respondent')).toHaveAccessibleName(/ಡಿ\. ಚಿಕ್ಕಮ್ಮ/);
    expect(flow.state().answers['respondent']).toBe(id);
  });

  it('is one line of Review, by name', async () => {
    await openForm({ at: 'review' });
    expect(screen.getByTestId('review-respondent')).toHaveAccessibleName(
      `Who is answering?, ${HEAD}, Change`,
    );
    await press('review-respondent');
    expect(option('respondent', String(chosen()[0]))).toBeChecked();
    expect(within(screen.getByTestId('step-respondent')).getByText('Back to review')).toBeTruthy();
  });
});
