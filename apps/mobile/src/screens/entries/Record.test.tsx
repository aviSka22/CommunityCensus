import { screen, userEvent, within } from '@testing-library/react-native';

import { SECOND_TAP_MS } from '@/design-system/base/second-tap';
import { renderIn, type Cell } from '@/dev/render';
import type { OpenedRecord } from '@/services/entries/my-entries';
import { VERSION_1 } from '@/services/form-engine/testing';
import type { PlaceRow } from '@/services/places/types';

import { RecordView, type RecordViewProps } from './Record';

jest.mock('expo-router', () => ({ useRouter: () => ({}) }));
jest.mock('@/services/local-store', () => ({ localStore: { subscribe: jest.fn() } }));

/** Time goes on between two taps, also from one test to the next. */
let now = 0;
beforeEach(() => {
  jest.spyOn(performance, 'now').mockImplementation(() => (now += SECOND_TAP_MS));
});
afterEach(() => jest.restoreAllMocks());

const none = () => undefined;
const names = (en: string) => ({ en, kn: `${en} (kn)` });
const PLACE: PlaceRow = {
  ...{ id: 'v1', level: 'village', names: names('Sample village'), isRetired: false },
  hobli: { id: 'h1', names: names('Sample hobli') },
  taluk: { id: 't1', names: names('Sample taluk') },
  district: { id: 'd1', names: names('Sample district') },
};
const FLAGS = { held: false, stuck: false, change_not_sent: false, server_status: null };
const HOUSEHOLD: OpenedRecord = {
  ...{ id: 'r1', reference: 'K7FM-0001', headName: 'Synthetika Rao', place: PLACE },
  ...{ savedAt: '2027-03-08T05:46:03Z', word: 'on_this_phone', withLeader: false, flags: FLAGS },
  ...{ canChange: true, isOpen: false },
  said: {
    ...{ definition: VERSION_1, atHome: 'yes', today: '2027-03-08' },
    // Ten digits that begin with 0 are no one's number.
    answers: { consent_count: 'yes', mobile: '0912345678', land: 'upto_2_acres' },
    persons: [{ id: 'p1', answers: { name: 'Synthetika Rao', relation: 'head' } }],
  },
};
const SENT = { word: 'sent', canChange: false } as const;

function draw(
  change: Partial<OpenedRecord> | null,
  props: Partial<RecordViewProps> = {},
  cell: Partial<Cell> = {},
) {
  return renderIn(
    { language: 'en', textSize: 'normal', ...cell },
    <RecordView
      record={{ state: 'ready', read: change === null ? null : { ...HOUSEHOLD, ...change } }}
      isInFlight={false}
      doing={null}
      trouble={null}
      offline={false}
      onChange={none}
      onGoOn={none}
      onGiveUp={none}
      onReadAgain={none}
      onBack={none}
      {...props}
    />,
  );
}
const press = (testID: string) => userEvent.setup().press(screen.getByTestId(testID));
const told = () => screen.getByTestId('record-told');
const answers = () => screen.queryAllByTestId(/^review-/);
const buttons = () => screen.queryAllByRole('button').map(({ props }) => props.accessibilityLabel);

describe('a household that is on this phone', () => {
  it('shows all that was said, and can be changed', async () => {
    const onChange = jest.fn();
    await draw({}, { onChange });
    expect(screen.getByTestId('record-name')).toHaveTextContent('Synthetika Rao');
    expect(screen.getByText('On this phone')).toBeOnTheScreen();
    expect(screen.getByTestId('record-reference')).toHaveTextContent('Reference: K7FM-0001');
    expect(screen.getByText('Saved: 8 Mar 2027, 11:16 AM')).toBeOnTheScreen();
    expect(screen.getByTestId('review-mobile')).toHaveTextContent(/09123 ?45678$/);
    expect(screen.getByTestId('review-place')).toHaveTextContent(/Sample village/);
    expect(screen.getByTestId('review-1-relation')).toBeOnTheScreen();
    // The answers themselves are read here, and nothing else.
    expect(answers().length).toBeGreaterThan(10);
    answers().forEach((row) => expect(row.props['accessibilityRole']).toBeUndefined());
    await press('change');
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('cannot be changed while it is in a request, and says so', async () => {
    const onChange = jest.fn();
    await draw({}, { isInFlight: true, onChange });
    expect(screen.getByTestId('change')).toBeDisabled();
    expect(screen.getByTestId('change')).toHaveTextContent(/Sending now/);
    await press('change');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('is not changed where its answers cannot be shown', async () => {
    await draw({ said: 'not_yet' });
    expect(screen.queryByTestId('change')).toBeNull();
    expect(screen.getByTestId('record-summary')).toHaveTextContent(
      'This app cannot show these answers yet. They are safe here.',
    );
  });

  it.each([
    ['sent', 'It has just been sent, so it can no longer be changed here.'],
    ['full', /^This phone is full\./],
    ['failed', /^Could not open it for a change\./],
    ['not_given_up', /^Could not give up the change\./],
  ] as const)('says what did not work: %s', async (trouble, words) => {
    await draw({}, { trouble });
    expect(screen.getByTestId(`trouble-${trouble}`)).toHaveTextContent(words);
  });
});

describe('a household that the server has', () => {
  it('can be read and not changed', async () => {
    await draw(SENT);
    expect(screen.getByText('Sent')).toBeOnTheScreen();
    expect(answers().length).toBeGreaterThan(10);
    expect(buttons()).toEqual(['Back']);
    expect(screen.queryByTestId('record-told')).toBeNull();
  });

  it.each([false, true])('is a summary once it was trimmed (offline: %s)', async (offline) => {
    await draw({ ...SENT, said: 'summary' }, { offline });
    expect(screen.getByTestId('record-name')).toHaveTextContent('Synthetika Rao');
    expect(screen.getByTestId('record-place')).toHaveTextContent(/^Sample village/);
    expect(screen.getByTestId('record-reference')).toHaveTextContent('Reference: K7FM-0001');
    expect(screen.getByTestId('record-summary')).toHaveTextContent(
      'All its details are stored safely at the census server. This phone keeps only this summary.',
    );
    expect(answers()).toEqual([]);
    expect(buttons()).toEqual(['Back']);
  });

  it('is with the leader, and nothing is asked of who collected it', async () => {
    await draw({ ...SENT, withLeader: true, flags: { ...FLAGS, held: true } });
    expect(screen.getByText('Sent')).toBeOnTheScreen();
    expect(screen.getByText('With your leader')).toBeOnTheScreen();
    expect(buttons()).toEqual(['Back']);
    expect(screen.queryByTestId('record-told')).toBeNull();
  });

  it.each([
    ['released', 'It is no longer with your leader. It is counted.'],
    ['duplicate', 'This family was counted already, so it is not counted twice.'],
    ['withdrawn', 'This family was taken out of the census.'],
    ['corrected', 'It was corrected after you sent it.'],
    ['erased', 'The details of this family were erased.'],
  ])('says what became of it there: %s', async (status, words) => {
    await draw({ ...SENT, flags: { ...FLAGS, server_status: status } });
    expect(told()).toHaveTextContent(words);
  });

  it('that was erased has no name and no answer', async () => {
    const flags = { ...FLAGS, server_status: 'erased' };
    await draw({ ...SENT, headName: null, said: 'summary', flags });
    expect(screen.getByTestId('record-name')).toHaveTextContent('Name erased');
    expect(screen.queryByTestId('record-summary')).toBeNull();
    expect(answers()).toEqual([]);
  });

  it('says nothing of a word that this app does not know', async () => {
    await draw({ ...SENT, flags: { ...FLAGS, server_status: 'toString' } });
    expect(screen.queryByTestId('record-told')).toBeNull();
  });
});

describe('a household that needs attention', () => {
  const ATTENTION = { word: 'needs_attention', canChange: false } as const;
  const WORDS = {
    stuck: {
      en: [
        'The server could not take this family yet.',
        'It is safe on this phone and is tried again every hour. Please tell your leader.',
      ],
      kn: [/ಸರ್ವರ್/, /ನಾಯಕ/],
    },
    change_not_sent: {
      en: [
        'Your change was not sent. The server already had this family.',
        'What you changed is kept on this phone. Please tell your leader what is to be corrected.',
      ],
      kn: [/ಬದಲಾವಣೆ/, /ನಾಯಕ/],
    },
  } as const;

  describe.each(['stuck', 'change_not_sent'] as const)('for it is %s', (flag) => {
    it.each(['en', 'kn'] as const)('says why, and what to do, in %s', async (language) => {
      await draw({ ...ATTENTION, flags: { ...FLAGS, [flag]: true } }, {}, { language });
      const [why, whatToDo] = WORDS[flag][language];
      expect(within(told()).getByText(why)).toBeOnTheScreen();
      expect(within(told()).getByText(whatToDo)).toBeOnTheScreen();
    });
  });

  it('was returned by the leader', async () => {
    await draw({ ...ATTENTION, flags: { ...FLAGS, server_status: 'returned' } });
    expect(told()).toHaveTextContent(
      'Your leader has returned this family.Please talk to your leader about it.',
    );
  });
});

describe('a change that is open', () => {
  it('can be gone on with, or given up after a question that names the family', async () => {
    const [onGoOn, onGiveUp] = [jest.fn(), jest.fn()];
    await draw({ isOpen: true }, { onGoOn, onGiveUp });
    expect(told()).toHaveTextContent('You are changing it. It is sent once you save.');
    expect(screen.queryByTestId('change')).toBeNull();
    await press('go-on');
    expect(onGoOn).toHaveBeenCalledTimes(1);

    await press('give-up');
    expect(screen.getByText('Give up the change for Synthetika Rao?')).toBeOnTheScreen();
    await press('keep');
    expect(screen.queryByTestId('give-up-question')).toBeNull();
    expect(onGiveUp).not.toHaveBeenCalled();

    await press('give-up');
    await press('confirm-give-up');
    expect(onGiveUp).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('give-up-question')).toBeNull();
  });

  it('has come too late once the server has the household, and can only be given up', async () => {
    await draw({ ...SENT, isOpen: true });
    expect(told()).toHaveTextContent(/can no longer be saved\.Please tell your leader/);
    expect(screen.queryByTestId('go-on')).toBeNull();
    expect(screen.getByTestId('give-up')).toBeEnabled();
  });

  it('waits while it is given up', async () => {
    await draw({ isOpen: true }, { doing: 'give_up' });
    expect(screen.getByTestId('give-up')).toBeDisabled();
    expect(screen.getByTestId('go-on')).toBeDisabled();
  });
});

describe('the page', () => {
  it('says that a household is not on this phone, and leads back', async () => {
    const onBack = jest.fn();
    await draw(null, { onBack });
    expect(screen.getByText('This family is not on this phone.')).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByRole('button', { name: 'Back' }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('says that it could not be read, that it is still stored, and reads again', async () => {
    const onReadAgain = jest.fn();
    await draw({}, { record: { state: 'error' }, onReadAgain });
    expect(screen.getByText('Could not open this record.')).toBeOnTheScreen();
    expect(screen.getByText('It is still stored.')).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByRole('button', { name: 'Try again' }));
    expect(onReadAgain).toHaveBeenCalledTimes(1);
  });
});
