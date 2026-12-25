import { act, screen, within } from '@testing-library/react-native';
import type { ComponentProps, ReactElement } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';

import { SECOND_TAP_MS } from '@/design-system/base/second-tap';
import * as row from '@/design-system/components/records/ReviewRow';
import { space } from '@/design-system/tokens';
import {
  answer,
  field,
  fillCard,
  openForm,
  option,
  pick,
  press,
  problems,
  write,
} from '@/dev/form-on-phone';
import { matrix, pageMoved } from '@/dev/render';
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

/** The lines of Review, in their order, as a screen reader says them. */
const lines = () =>
  screen
    .queryAllByTestId(/^review-/)
    .map(
      ({ props }) =>
        [
          String(props['testID']).replace('review-', ''),
          String(props['accessibilityLabel']),
        ] as const,
    );
const line = (code: string) => screen.getByTestId(`review-${code}`);
type LineProps = ComponentProps<typeof row.ReviewRow>;
const step = () => screen.getByTestId(/^step-(?!progress|help)/).props['testID'] as string;

const FIVE = familyOf(5);
const NAMES = FIVE.people.map(({ name }) => String(name ?? FIVE.household['head_name']));

describe('Review', () => {
  it('has a line for every question that is asked, in its groups, and none for another', async () => {
    await openForm({ at: 'review' });
    const headers = screen.getAllByRole('header').map(({ children }) => children[0]);
    expect(headers).toEqual([
      ...['Add household', 'Check the answers', 'The visit', 'About the family'],
      ...NAMES,
      ...['The person who answers', 'Consent'],
    ]);
    const card = (number: number, ...codes: string[]) => codes.map((code) => `${number}-${code}`);
    const always = ['name', 'relation', 'gender', 'birth', 'lives_where'];
    const grownUp = [...always, 'marital_status', 'education'];
    expect(lines().map(([code]) => code)).toEqual([
      ...['at_home', 'place'],
      ...['sub_community', 'head_name', 'mobile', 'ration_card'],
      ...['income_band', 'house_ownership', 'house_type', 'land'],
      ...card(1, ...grownUp, 'work', 'own_mobile'),
      ...card(2, ...grownUp, 'work', 'own_mobile'),
      // Whoever is 25 or younger is asked about studying, and the class only of who studies.
      ...card(3, ...grownUp, 'studying', 'work', 'own_mobile'),
      ...card(4, ...always, 'education', 'studying', 'study_class', 'own_mobile'),
      ...card(5, ...grownUp, 'work', 'own_mobile'),
      ...['respondent', 'consent_count', 'consent_contact'],
    ]);
    // The meeting place is a line like any other, in place of the tick there once was (PA-39).
    expect(screen.queryAllByRole('checkbox')).toEqual([]);
  });

  it.each(matrix)(
    'says every answer in words, in $language, $theme, $textSize, phone at $phoneScale',
    async (cell) => {
      await openForm({ at: 'review', ...cell });
      const said = Object.fromEntries(lines());
      const words =
        cell.language === 'en'
          ? {
              sub_community: 'Sub-community, Sub-community 04, Change',
              land: 'Farm land of the family, Not answered, Change',
              '4-birth': 'Age or date of birth, 1 Jun 2012, Change',
              '5-birth': 'Age or date of birth, 74 years, Change',
              '3-own_mobile': 'Own mobile number, 0123456789, Change',
              consent_contact:
                'May we contact the family later about schemes and help?, No, Change',
            }
          : {
              sub_community: 'ಉಪ ಸಮುದಾಯ, ಉಪ ಸಮುದಾಯ 04, ಬದಲಿಸಿ',
              land: 'ಕುಟುಂಬದ ಕೃಷಿ ಭೂಮಿ, ಉತ್ತರಿಸಿಲ್ಲ, ಬದಲಿಸಿ',
              '4-birth': 'ವಯಸ್ಸು ಅಥವಾ ಹುಟ್ಟಿದ ದಿನಾಂಕ, 1 ಜೂನ್ 2012, ಬದಲಿಸಿ',
              '5-birth': 'ವಯಸ್ಸು ಅಥವಾ ಹುಟ್ಟಿದ ದಿನಾಂಕ, 74 ವರ್ಷ, ಬದಲಿಸಿ',
              '3-own_mobile': 'ಸ್ವಂತ ಮೊಬೈಲ್ ಸಂಖ್ಯೆ, 0123456789, ಬದಲಿಸಿ',
              consent_contact: 'ಯೋಜನೆ ಮತ್ತು ಸಹಾಯದ ಬಗ್ಗೆ ಮುಂದೆ ನಿಮ್ಮನ್ನು ಸಂಪರ್ಕಿಸಬಹುದೇ?, ಇಲ್ಲ, ಬದಲಿಸಿ',
            };
      expect(said).toMatchObject(words);
      for (const [, name] of lines()) expect(name).not.toMatch(/undefined|null|\{\{/);
    },
  );

  it('of a household that is saved lets everything be changed but what was said to the notice', async () => {
    const { flow, store } = await openForm({ at: 'review' });
    await press('save');
    await press('done');
    const [saved] = await store.listRecords();
    await act(async () => {
      await store.openChangeDraft(saved?.id ?? '');
      await flow.resume(saved?.id ?? '');
    });
    const fixed = lines().filter(([, name]) => !name.endsWith(', Change'));
    expect(fixed).toEqual([
      ['consent_count', 'Does the family agree to be counted?, Yes'],
      ['consent_contact', 'May we contact the family later about schemes and help?, No'],
    ]);
    // They are read as before, and there is nothing to press.
    for (const [code] of fixed) expect(line(code)).toHaveProp('accessible', true);
    expect(within(line('consent_count')).queryAllByText('Change')).toEqual([]);
    await press('review-consent_count');
    expect(step()).toBe('step-review');
    await press('review-mobile');
    expect(step()).toBe('step-household');
  });

  it('leads to the question of a line, and back, with what was changed', async () => {
    const { flow, store } = await openForm({ at: 'review' });
    await press('review-land');
    expect(step()).toBe('step-household');
    // One button, and it says where it leads.
    expect(screen.getByTestId('next')).toHaveAccessibleName('Back to review');
    await answer('land', 'none');
    await press('next');
    expect(line('land')).toHaveAccessibleName('Farm land of the family, No land, Change');
    await press('review-5-work');
    expect(step()).toBe('step-members');
    expect(flow.state().openCard).toBe(flow.state().persons[4]?.id);
    await pick('work', 'retired');
    await press('next');
    expect(line('5-work')).toHaveAccessibleName('Main work, Retired, Change');
    await press('review-consent_contact');
    await answer('consent_contact', 'yes');
    await press('next');
    await press('save');
    const { answers, persons } = await lastSaved(store);
    expect(answers).toMatchObject({ land: 'none', consent_contact: 'yes' });
    expect(persons[4]?.answers['work']).toBe('retired');
  });

  it.each([
    ['of the family', 'mobile', 'field-mobile'],
    ['about a person', '3-own_mobile', 'field-own_mobile'],
  ])('opens again at the line %s that was being changed', async (_whose, code, typed) => {
    const { phone } = await openForm({ at: 'review' });
    const looked = View.prototype.measureLayout as jest.Mock;
    looked.mockClear();
    await screen.unmount();
    // Where nothing was being changed it opens at its beginning.
    await openForm({ at: 'review', phone });
    await pageMoved();
    expect(looked).not.toHaveBeenCalled();
    await press(`review-${code}`);
    await write(typed, '0111111111');
    // The app ends here, and the household is taken from the list.
    await screen.unmount();
    looked.mockClear();
    await openForm({ at: 'review', phone });
    await pageMoved();
    const pieces = looked.mock.contexts as { props: { children: ReactElement<LineProps> } }[];
    expect(pieces.map(({ props }) => props.children.props.testID)).toEqual([`review-${code}`]);
    expect(line(code)).toHaveAccessibleName(/, 0111111111, /);
  });

  it('asks what a change has brought up before it leads back', async () => {
    await openForm({ at: 'review' });
    await press('review-sub_community');
    await answer('sub_community', 'other');
    await press('next');
    expect(step()).toBe('step-household');
    expect(problems()).toEqual(['This answer is needed.']);
    await write('field-sub_community_other', 'ಹೊಸ ಹೆಸರು');
    await press('next');
    expect(step()).toBe('step-review');
    expect(line('sub_community')).toHaveAccessibleName('Sub-community, Other, Change');
    expect(line('sub_community_other')).toHaveAccessibleName(
      'Name of the sub-community, ಹೊಸ ಹೆಸರು, Change',
    );
  });

  it.each([
    ['yes', 'Meeting place, At their home, Change'],
    ['no', 'Meeting place, Somewhere else, Change'],
  ])('says where the family was met, and the record too: %s', async (atHome, said) => {
    const { store } = await openForm({ at: 'review' });
    await press('review-at_home');
    await press(`choice-${atHome}`);
    await press('next');
    expect(line('at_home')).toHaveAccessibleName(said);
    await press('save');
    expect(await lastSaved(store)).toMatchObject({ at_home: atHome });
  });
});

describe('a check of the form', () => {
  it.each([
    ['age_over_120', 'birth', '121', 'The age is over 120. Please check it.'],
    ['mobile_not_ten_digits', 'own_mobile', '09123', 'A mobile number has ten digits.'],
  ])('%s holds Next, with its text beside the question', async (_code, question, typed, said) => {
    await openForm({ at: 'members' });
    await fillCard(FIVE.people[0] ?? {});
    await write(question === 'birth' ? 'age' : `field-${question}`, typed);
    await press('next');
    expect(step()).toBe('step-members');
    expect(problems()).toEqual([said]);
    await write(
      question === 'birth' ? 'age' : `field-${question}`,
      question === 'birth' ? '52' : '',
    );
    expect(problems()).toEqual([]);
    await press('next');
    expect(step()).toBe('step-respondent');
  });

  it('date_in_future holds Next, and so does an answer that is missing', async () => {
    await openForm({ at: 'members' });
    await press('next');
    expect(step()).toBe('step-members');
    // Gender, and the age or the date; what hangs on the age is not asked before it is known.
    expect(problems()).toEqual(['This answer is needed.', 'This answer is needed.']);
    await fillCard({ gender: 'male', birth: { birth_date: '2027-03-09' } });
    await press('next');
    expect(step()).toBe('step-members');
    expect(problems()).toEqual(['This date is after today. Please check it.']);
  });

  it('no_head refuses a prepared draft at Save, and says so where the head is chosen', async () => {
    const before = await openForm({ at: 'review' });
    const [draft] = await before.store.listDrafts();
    await before.store.updateDraft(draft?.recordId ?? '', ({ answers, persons }) => ({
      answers: { ...answers, head_name: 'Sample' },
      persons: persons.slice(1),
    }));
    await screen.unmount();
    const { flow, store } = await openForm({ at: 'review', phone: before.phone });
    await press('save');
    expect(step()).toBe('step-members');
    expect(problems()).toEqual(['Nobody is marked as the head of the family. Choose who it is.']);
    expect(await store.listRecords()).toEqual([]);
    const [newHead] = flow.state().persons;
    expect(flow.state().openCard).toBe(newHead?.id);
    await pick('relation', 'head');
    await press('next');
    // Who was the head has gone, and with them who answered: the new head does.
    expect(step()).toBe('step-respondent');
    await press('next');
    await press('save');
    const { answers, persons } = await lastSaved(store);
    expect([answers['head_name'], answers['respondent']]).toEqual([NAMES[1], newHead?.id]);
    expect(persons[0]?.answers).toMatchObject({ name: NAMES[1], relation: 'head' });
  });

  const TWINS: Family = {
    ...FIVE,
    people: FIVE.people.map((person, at) =>
      at === 2 ? { ...person, name: NAMES[1] ?? '' } : person,
    ),
  };
  it.each<[string, Family, string]>([
    ['family_over_15', familyOf(16), 'This family has more than 15 people.'],
    ['same_name_twice', TWINS, `More than one person has the name ${NAMES[1]}.`],
  ])('%s is passed with one tap, listed, and in the bytes', async (code, family, said) => {
    const { store } = await openForm({ at: 'review', family });
    // The form was filled in without its screens here, so it asks at Save.
    await press('save');
    const sheet = within(screen.getByTestId('soft-checks'));
    expect(sheet.getByTestId(`soft-${code}`)).toHaveTextContent(said);
    // Who closes the sheet looks at the answers, and nothing is saved.
    await press('close');
    expect(screen.queryByTestId('soft-checks')).toBeNull();
    expect(await store.listRecords()).toEqual([]);
    await press('save');
    await press('continue-anyway');
    expect((await lastSaved(store)).flags).toEqual([code]);
  });

  it('is asked and passed while the lines stand still, however many there are', async () => {
    const { store } = await openForm({ at: 'review', family: familyOf(16) });
    const drawn = jest.spyOn(row, 'ReviewRow');
    await press('save');
    await press('close');
    await press('save');
    await press('continue-anyway');
    expect(await store.listRecords()).toHaveLength(1);
    expect(drawn).not.toHaveBeenCalled();
  });

  it('that was passed on the way is listed on Review, and not asked about again', async () => {
    const { store } = await openForm({ at: 'members', family: TWINS, isFilled: true });
    await press('next');
    await press('continue-anyway');
    await press('back');
    await press('next');
    expect(screen.queryByTestId('soft-checks')).toBeNull();
    expect(step()).toBe('step-respondent');
    await press('next');
    expect(screen.getByTestId('passed')).toHaveTextContent(
      `More than one person has the name ${NAMES[1]}.`,
    );
    expect(screen.getByRole('header', { name: 'You have checked this' })).toBeOnTheScreen();
    // Where there are two, their frames do not touch.
    const { style } = screen.getByTestId('passed').parent?.props ?? {};
    expect(StyleSheet.flatten(style as ViewStyle)).toMatchObject({ gap: space.md });
    await press('save');
    expect((await lastSaved(store)).flags).toEqual(['same_name_twice']);
  });
});

it('what is chosen in advance shows as an ordinary answer when a line is opened', async () => {
  await openForm({ at: 'review' });
  await press('review-3-gender');
  expect(option('gender', 'female')).toBeChecked();
  expect(field('gender').getAllByRole('radio', { checked: true })).toHaveLength(1);
});
