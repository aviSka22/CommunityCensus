import { screen, userEvent, waitFor, within } from '@testing-library/react-native';

import { SECOND_TAP_MS } from '@/design-system/base/second-tap';
import { buildView } from '@/services/form-engine';
import { FAMILY, given, person } from '@/services/form-engine/testing';

import { renderIn } from '../render';

import { FormList, FAMILIES } from './FormList';
import { FormPreview, type FormPreviewProps } from './FormPreview';
import { formFiles } from './form-files';
import { everythingAsked, formNamed, formNames } from './forms';
import { stepTiming } from './step-timing';

jest.mock('./form-files');
jest.mock('expo-network', () => ({
  addNetworkStateListener: () => ({ remove: () => undefined }),
  getNetworkStateAsync: () => Promise.resolve({ isConnected: true }),
}));
// Nothing is saved: what would keep an answer is not even loaded.
jest.mock('@/services/local-store', () => {
  throw new Error('The Form preview has reached for the store.');
});
jest.mock('@/services/collection', () => {
  throw new Error('The Form preview has reached for the flow of the form.');
});

let now = 0;
beforeEach(() => {
  // A press takes as long as a finger does, and a form is many of them.
  jest.useFakeTimers();
  jest.spyOn(performance, 'now').mockImplementation(() => (now += SECOND_TAP_MS));
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

const press = (testID: string) => userEvent.press(screen.getByTestId(testID));
/** The whole text at once, and the field is left. */
const enter = (testID: string, text: string) => userEvent.paste(screen.getByTestId(testID), text);
/** One answer from the rows or the chips of a question. */
const choose = (code: string, option: string) =>
  userEvent.press(within(screen.getByTestId(`field-${code}`)).getByTestId(`choice-${option}`));

/** One answer from a list that opens by a tap. */
async function pick(code: string, option: string) {
  await press(`field-${code}`);
  await press(`choice-${option}`);
}

const draw = (props: Partial<FormPreviewProps> = {}) =>
  renderIn(
    { language: 'en' },
    <FormPreview
      name="form-v0001"
      definition={formNamed('form-v0001')}
      family={given({})}
      onLeave={jest.fn()}
      {...props}
    />,
  );
const panel = async () => {
  await press('open-panel');
  const lines = within(screen.getByTestId('engine-panel'))
    .getAllByText(/^[\w ]+: /)
    .map(({ children }) => String(children[0]));
  await press('close');
  return Object.fromEntries(lines.map((line) => line.split(/: (.*)/s) as [string, string]));
};

describe('the forms', () => {
  it('are every version in the repository, and the fixtures', async () => {
    expect(Object.keys(formFiles)).toContain('form-v0001');
    const open = jest.fn();
    await renderIn({ language: 'kn' }, <FormList onOpen={open} onBack={jest.fn()} />);
    for (const name of formNames) expect(screen.getByTestId(`open-${name}`)).toBeOnTheScreen();
    await press('open-form-v0001');
    await press('choice-twelve');
    await press('open-form-all-types');
    expect(open.mock.calls).toEqual([
      ['form-v0001', 'nobody'],
      ['form-all-types', 'twelve'],
    ]);
  });

  it.each(formNames)('%s is understood by this build, and its pictures ask everything', (name) => {
    const definition = formNamed(name);
    const family = given({}, person('p1'));
    const { steps, members } = buildView(everythingAsked(definition), family, '2026-12-22');
    const shown = [...steps, ...members].flatMap(({ questions }) => questions);
    expect(new Set(shown.map(({ code }) => code))).toEqual(
      new Set(definition.questions.map(({ code }) => code)),
    );
  });

  it('one that is not understood is not drawn at all', () => {
    expect(() => formNamed('form-v9999')).toThrow('not understood');
  });
});

describe('a form that is filled in', () => {
  it('goes from step to step', async () => {
    await draw();
    await press('next');
    expect(screen.getAllByTestId('question-error')).toHaveLength(2);
    await choose('consent_count', 'yes');
    await choose('consent_contact', 'no');
    await press('next');

    expect(screen.getByTestId('step-household')).toBeOnTheScreen();
    await choose('sub_community', 'sc02');
    await enter('field-head_name', 'ಮಾದರಿ');
    await enter('field-mobile', '೦೧೨೩೪೫೬೭೮೯');
    await choose('ration_card', 'none');
    await press('next');

    expect(screen.getByTestId('step-members')).toBeOnTheScreen();
    expect(await panel()).toMatchObject({
      answers: expect.stringContaining('"mobile":"0123456789"') as string,
    });
  });

  it('ends with what the record would say', async () => {
    const family = given({ ...FAMILY.answers, respondent: null });
    await draw({ startAt: 'members', family });
    await press('add-person');
    await enter('field-name', 'ಮಾದರಿ');
    await pick('relation', 'head');
    await choose('gender', 'female');
    await enter('age', '40');
    await choose('marital_status', 'widowed');
    await pick('education', 'sslc');
    await pick('work', 'home');
    expect(await panel()).toMatchObject({ hard: '-', soft: '-', flags: '-' });
    await press('next');

    const says = screen.getByTestId('engine-panel');
    expect(within(says).getByText(/^answers: .*"mobile":"0123456789"/)).toBeOnTheScreen();
    expect(within(says).getByText(/^answers: .*"respondent":"p1"/)).toBeOnTheScreen();
    expect(within(says).getByText(/^answers 1: .*"lives_where":"here"/)).toBeOnTheScreen();
  });

  it('takes the presets from the engine: the gender from the relation, and the head', async () => {
    await draw({ startAt: 'members' });
    await press('add-person');
    await pick('relation', 'son');
    expect(await panel()).toMatchObject({
      'answers 1': expect.stringContaining('"gender":"male"') as string,
      answers: expect.stringContaining('"respondent":null') as string,
    });
  });

  it('puts no preset back that the member has changed', async () => {
    const other = person('p2', { name: 'Raju', relation: 'spouse' });
    await draw({ startAt: 'members', family: given({}, person('p1'), other) });
    await pick('relation', 'head');
    await enter('age', '40');
    expect(await panel()).toMatchObject({ answers: expect.stringContaining('"p1"') as string });
    await choose('respondent', 'p2');
    await enter('age', '41');
    expect(await panel()).toMatchObject({ answers: expect.stringContaining('"p2"') as string });
  });

  it('nor the gender, once the relation has said it', async () => {
    await draw({ startAt: 'members', family: given({}, person('p1')) });
    await pick('relation', 'son');
    await choose('gender', 'female');
    await enter('age', '4');
    expect(within(screen.getByTestId('field-gender')).getByTestId('choice-female')).toBeChecked();
  });

  it('asks about a soft problem once', async () => {
    const child = person('p1', {
      ...{ name: 'Uma', relation: 'head', gender: 'female', birth: { age: 12 } },
      ...{ lives_where: 'here', education: 'primary', studying: 'no' },
    });
    await draw({ startAt: 'members', family: given({ respondent: 'p1' }, child) });
    await press('next');
    expect(screen.queryByTestId('engine-panel')).toBeNull();
    await press('continue-anyway');
    expect(screen.getByTestId('engine-panel')).toBeOnTheScreen();
    await press('close');
    await press('next');
    expect(screen.queryByTestId('continue-anyway')).toBeNull();
    expect(screen.getByTestId('engine-panel')).toBeOnTheScreen();
  });

  it('says on each card whether it is complete, and opens the one where something is wrong', async () => {
    const complete = person('p2', {
      ...{ name: 'Uma', relation: 'sister', gender: 'female', birth: { age: 4 } },
      ...{ lives_where: 'here', studying: 'no' },
    });
    const family = given({}, person('p1', { name: 'Raju' }), complete);
    await draw({ startAt: 'members', family });
    expect(screen.getByTestId('person-1-head')).toHaveAccessibleName('Raju, not complete yet');
    expect(screen.getByTestId('person-2-head')).toHaveAccessibleName(
      'Uma, Sister, 4 years, complete',
    );
    await press('person-1-head');
    expect(screen.queryByTestId('field-name')).toBeNull();
    await press('next');
    expect(within(screen.getByTestId('person-1')).getByTestId('field-name')).toBeOnTheScreen();
  });

  it('says what is hard and soft, and at whom', async () => {
    await draw({
      startAt: 'members',
      family: given({}, { id: 'a', answers: { relation: 'head', birth: { age: 12 } } }),
    });
    const { hard, soft, flags } = await panel();
    expect(hard).toContain('mandatory_missing name 1');
    expect(hard).toContain('mandatory_missing respondent');
    expect([soft, flags]).toEqual(['head_under_18', 'head_under_18']);
  });

  it('begins with a family of twelve, one card open at a time', async () => {
    await draw({ startAt: 'members', family: FAMILIES.twelve });
    expect(screen.getAllByTestId(/^person-\d+$/)).toHaveLength(12);
    expect(screen.getAllByTestId('field-name')).toHaveLength(1);
    await press('person-3-head');
    expect(screen.getAllByTestId('field-name')).toHaveLength(1);
    expect(screen.getByTestId('field-name').props['value']).toBe(
      FAMILIES.twelve.persons[2]?.answers['name'],
    );
  });

  it('goes back a step, and from the first one leaves', async () => {
    const leave = jest.fn();
    await draw({ startAt: 'household', onLeave: leave });
    await press('back');
    expect(screen.getByTestId('step-consent')).toBeOnTheScreen();
    expect(leave).not.toHaveBeenCalled();
    await press('back');
    expect(leave).toHaveBeenCalledTimes(1);
  });

  it('times each change of a step, for the self-check screen', async () => {
    const before = stepTiming.taken().step.length;
    await draw({ startAt: 'members', family: FAMILIES.twelve });
    await press('back');
    await waitFor(() => expect(stepTiming.taken().step).toHaveLength(before + 1));
    await press('back');
    await waitFor(() => expect(stepTiming.taken().step).toHaveLength(before + 2));
  });

  it('of which the middle one counts, not a slow one', () => {
    const clock = jest.spyOn(performance, 'now');
    // It keeps the last hundred, so none of the tests before this one is among them.
    for (let ms = 1; ms <= 100; ms += 1) {
      clock.mockReturnValueOnce(0).mockReturnValueOnce(ms < 60 ? ms : 9000);
      stepTiming.begin('step');
      stepTiming.drawn();
    }
    expect(stepLine()[1]).toBe('Form preview, step: 51 ms, median of 100');
  });
});
