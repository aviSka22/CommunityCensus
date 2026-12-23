import { act, screen } from '@testing-library/react-native';

import { SECOND_TAP_MS } from '@/design-system/base/second-tap';
import { answer, chosen, openForm, press, problems, setFault } from '@/dev/form-on-phone';
import { familyOf, fillUpTo, lastSaved } from '@/services/collection/testing';
import { ageOn, type FormDefinition } from '@/services/form-engine';
import { VERSION_1 } from '@/services/form-engine/testing';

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
/** Another notice, as the lawyer's words will come: in a form, with a number of its own. */
const LATER: FormDefinition = {
  ...VERSION_1,
  version_no: 2,
  consent: {
    ...VERSION_1.consent,
    notice_version: 7,
    text: { kn: 'ಹೊಸ ಸೂಚನೆ.\nಎರಡನೇ ಸಾಲು.', en: 'A new notice.\nIts second line.' },
  },
};

/** The lines of the notice, with the language that a screen reader is told. */
const lines = () =>
  screen
    .getAllByTestId(/^notice-(kn|en)$/)
    .map(({ props, children }) => [props['accessibilityLanguage'], children[0]]);
const linesOf = ({ consent }: FormDefinition, ...languages: ('kn' | 'en')[]) =>
  languages.flatMap((language) => consent.text[language].split('\n').map((it) => [language, it]));
const asked = () =>
  screen
    .queryAllByTestId(/^field-/)
    .map(({ props }) => String(props['testID']).replace('field-', ''));
const version = () => screen.getByTestId('version-of-notice').children[0];

describe('the notice', () => {
  it.each([
    ['kn', VERSION_1, ['kn'], 'ಸೂಚನೆಯ ಆವೃತ್ತಿ 1'],
    ['en', VERSION_1, ['kn', 'en'], 'Notice version 1'],
    ['kn', LATER, ['kn'], 'ಸೂಚನೆಯ ಆವೃತ್ತಿ 7'],
    ['en', LATER, ['kn', 'en'], 'Notice version 7'],
  ] as const)(
    'stands in Kannada first when the app speaks %s, as its form has it',
    async (language, definition, languages, said) => {
      await openForm({ at: 'consent', language, definition });
      expect(lines()).toEqual(linesOf(definition, ...languages));
      expect(version()).toBe(said);
    },
  );

  it.each([VERSION_1, LATER])('says the version that the saved bytes hold', async (definition) => {
    const app = await openForm({ at: 'consent', definition });
    const shown = Number(String(version()).replace('Notice version ', ''));
    await answer('consent_count', 'yes');
    await answer('consent_contact', 'no');
    await act(() => fillUpTo(app, 'review', ONE));
    await press('save');
    const { consent, answers } = await lastSaved(app.store);
    expect(consent).toEqual({ at: '2027-03-08T05:46:03Z', notice_version: shown });
    expect(shown).toBe(definition.consent.notice_version);
    expect(answers).toMatchObject({ consent_count: 'yes', consent_contact: 'no' });
  });

  it('stays the one that the household was begun with, after a new one has started', async () => {
    const app = await openForm({ at: 'consent' });
    await press('back');
    await press('back');
    app.world.versions.push({
      versionNo: 2,
      status: 'published',
      startsAt: null,
      definition: LATER,
    });
    await act(() => app.flow.start());
    await press('resume-1');
    await press('next');
    expect(lines()).toEqual(linesOf(VERSION_1, 'kn', 'en'));
    expect(version()).toBe('Notice version 1');
  });

  it('is short, and is read aloud by the member: no control plays or records', async () => {
    const words = VERSION_1.consent.text.kn.split(/\s+/);
    expect(words).toHaveLength(46);
    expect(words.length).toBeLessThanOrEqual(60);
    await openForm({ at: 'consent' });
    await answer('consent_count', 'yes');
    const names = (['button', 'radio', 'link', 'togglebutton', 'adjustable'] as const).flatMap(
      (role) => screen.queryAllByRole(role).map(({ props }) => props['accessibilityLabel']),
    );
    expect(names).toEqual(['Back', 'Help', 'Next', 'Yes', 'No', 'Yes', 'No']);
  });
});

describe('the two questions', () => {
  it('have nothing chosen, and the second one comes only after a yes to the first', async () => {
    const { flow } = await openForm({ at: 'consent' });
    expect([asked(), chosen()]).toEqual([['consent_count'], []]);
    await press('next');
    expect(problems()).toEqual(['This answer is needed.']);
    await answer('consent_count', 'no');
    expect([asked(), chosen()]).toEqual([['consent_count'], ['no']]);
    expect(problems()).toEqual([]);
    await answer('consent_count', 'yes');
    expect([asked(), chosen()]).toEqual([['consent_count', 'consent_contact'], ['yes']]);
    await press('next');
    expect(problems()).toEqual(['This answer is needed.']);
    await answer('consent_contact', 'no');
    await press('next');
    expect(flow.state().page).toBe('place');
  });

  it('say that an answer could not be kept, and keep it when it is tried again', async () => {
    const { store, phone } = await openForm({ at: 'consent' });
    setFault(phone, 'broken');
    await answer('consent_count', 'yes');
    expect(screen.getByTestId('state-error')).toHaveTextContent(
      /^Could not keep this answer\.Nothing is lost\./,
    );
    setFault(phone, 'none');
    await press('retry');
    expect([asked(), chosen()]).toEqual([['consent_count', 'consent_contact'], ['yes']]);
    expect((await store.listDrafts())[0]).toMatchObject({
      answers: { consent_count: 'yes' },
      consentAt: '2027-03-08T05:46:03Z',
    });
  });
});

it('one grown-up answers for a household with two children, and one consent is saved', async () => {
  const { store, flow } = await openForm({ at: 'review', family: familyOf(6) });
  await press('save');
  const { consent, answers, persons } = await lastSaved(store);
  const ages = persons.map(({ answers: said }) => ageOn(said['birth'], '2027-03-08'));
  expect(ages).toEqual([52, 47, 22, 14, 74, 2]);
  expect(consent).toEqual({ at: '2027-03-08T05:46:03Z', notice_version: 1 });
  expect(answers).toMatchObject({ consent_count: 'yes', respondent: persons[0]?.id });
  // No person has a consent of their own, and nothing says one is missing.
  const codes = persons.flatMap((person) => [
    ...Object.keys(person),
    ...Object.keys(person.answers),
  ]);
  expect(codes.filter((code) => /consent/.test(code))).toEqual([]);
  expect(flow.state().stage).toBe('saved');
});
