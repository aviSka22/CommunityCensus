import { screen, userEvent, waitFor, within } from '@testing-library/react-native';

import { SECOND_TAP_MS } from '@/design-system/base/second-tap';
import { given } from '@/services/form-engine/testing';

import { renderIn } from '../render';

import { FormList, FAMILIES } from './FormList';
import { FormPreview, type FormPreviewProps } from './FormPreview';
import { formFiles } from './form-files';
import { everythingAsked, formNamed, formNames } from './forms';
import { stepLine, stepTiming } from './step-timing';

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
const type = (testID: string, text: string) => userEvent.type(screen.getByTestId(testID), text);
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

  it.each(formNames)('%s is understood by this build, and still with everything asked', (name) => {
    const definition = formNamed(name);
    expect(everythingAsked(definition).questions).toHaveLength(definition.questions.length);
  });

  it('one that is not understood is not drawn at all', () => {
    expect(() => formNamed('form-v9999')).toThrow('not understood');
  });
});

describe('a form that is filled in', () => {
  it('goes from step to step, and ends with what the record would say', async () => {
    await draw();
    await press('next');
    expect(screen.getAllByTestId('question-error')).toHaveLength(2);
    await choose('consent_count', 'yes');
    await choose('consent_contact', 'no');
    await press('next');

    expect(screen.getByTestId('step-household')).toBeOnTheScreen();
    await choose('sub_community', 'sc02');
    await type('field-head_name', 'ಮಾದರಿ');
    await type('field-mobile', '೦೧೨೩೪೫೬೭೮೯');
    await choose('ration_card', 'none');
    await press('next');

    expect(screen.getByTestId('step-members')).toBeOnTheScreen();
    await press('add-person');
    await type('field-name', 'ಮಾದರಿ');
    await pick('relation', 'head');
    await choose('gender', 'female');
    await type('age', '40');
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
    expect(stepLine()).toEqual([
      'timing-preview-step',
      expect.stringMatching(/^Form preview, step: \d+ ms, median of \d+$/),
    ]);
  });
});
