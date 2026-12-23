import { screen } from '@testing-library/react-native';

import { SECOND_TAP_MS } from '@/design-system/base/second-tap';
import { answer, chosen, keptOn, openForm, press, setFault } from '@/dev/form-on-phone';
import { familyOf, HERE, THERE } from '@/services/collection/testing';
import { find, list } from '@/services/places';
import type { Place } from '@/services/record-store/types';

jest.mock('expo-router', () => ({
  useRouter: () => ({ dismissTo: () => undefined }),
  usePreventRemove: () => undefined,
}));
jest.mock('expo-network', () => ({
  addNetworkStateListener: () => ({ remove: () => undefined }),
  getNetworkStateAsync: () => Promise.resolve({ isConnected: true }),
}));

/** Time goes on between two taps, also from one test to the next, unless a test holds it. */
let now = 0;
let isHeld = false;
const holdTime = () => {
  now += SECOND_TAP_MS;
  isHeld = true;
};
beforeEach(() => {
  isHeld = false;
  jest.spyOn(performance, 'now').mockImplementation(() => (now += isHeld ? 0 : SECOND_TAP_MS));
});
afterEach(() => jest.restoreAllMocks());

const ONE = familyOf(1);
const nameOf = (id: string) => find(id)?.names.en ?? '';
const counted = ({ village_id: villageId }: Place) => [{ villageId, count: 1 }];

/** The family has given every answer, and then changes its mind. Its village is known. */
async function changedMind() {
  const app = await openForm({ at: 'review', family: ONE });
  await press('review-consent_count');
  await answer('consent_count', 'no');
  return app;
}
/** The first family of a new phone says No to the notice. No village is known. */
async function saidNo() {
  const app = await openForm({ at: 'consent' });
  await answer('consent_count', 'no');
  return app;
}
/** One place from each level, from wherever the pickers stand. */
async function choose(place: Place, ...levels: ('district' | 'taluk' | 'hobli' | 'village')[]) {
  for (const level of levels) {
    await press(`place-${level}`);
    await press(`choice-${place[`${level}_id`]}`);
  }
}
const isAsked = () => screen.queryByTestId('declined') !== null;

describe('a family that does not agree', () => {
  it('is told that nothing is kept, and is counted in its village when that is confirmed', async () => {
    const { flow, phone } = await changedMind();
    // The button leads on, also where the page was opened from Review.
    expect(screen.getByTestId('next')).toHaveAccessibleName('Next');
    await press('next');
    expect(isAsked()).toBe(true);
    expect(screen.getByText('Nothing about this family will be kept.')).toBeOnTheScreen();
    expect(screen.getByTestId('village')).toHaveTextContent(nameOf(HERE.village_id));
    expect(await keptOn(phone)).toMatchObject({ drafts: [{}], counted: [] });
    await press('confirm');
    expect(await keptOn(phone)).toEqual({ drafts: [], counted: counted(HERE) });
    expect(flow.state()).toMatchObject({ stage: 'closed', isDeclined: true });
  });

  it('is counted in another village where the member changes it', async () => {
    const { phone } = await changedMind();
    await press('next');
    await press('change-place');
    await choose(THERE, 'district', 'taluk', 'hobli', 'village');
    expect(screen.getByTestId('village')).toHaveTextContent(nameOf(THERE.village_id));
    await press('confirm');
    expect(await keptOn(phone)).toEqual({ drafts: [], counted: counted(THERE) });
  });

  it('leads back to the notice, with nothing changed', async () => {
    const { flow, phone } = await changedMind();
    const before = await keptOn(phone);
    await press('next');
    await press('change-place');
    await choose(THERE, 'district');
    await press('back');
    expect(screen.getByTestId('step-consent')).toBeOnTheScreen();
    expect(chosen()).toEqual(['no']);
    expect(flow.state().place).toEqual(HERE);
    expect(await keptOn(phone)).toEqual(before);
    // The family may agree after all.
    await answer('consent_count', 'yes');
    await press('next');
    expect(screen.getByTestId('step-review')).toBeOnTheScreen();
  });
});

describe('Confirm without a village', () => {
  it('waits until one is chosen, and says so', async () => {
    const { flow, phone } = await saidNo();
    await press('next');
    expect(screen.getByText('Choose the village.')).toBeOnTheScreen();
    expect(screen.queryByTestId('question-error')).toBeNull();
    const declined = jest.spyOn(flow, 'decline');
    await press('confirm');
    expect(screen.getByTestId('question-error')).toHaveTextContent(
      'Choose the place of the family.',
    );
    expect(await keptOn(phone)).toMatchObject({ drafts: [{}], counted: [] });
    await choose(HERE, 'district', 'taluk', 'hobli');
    expect(screen.queryByTestId('question-error')).toBeNull();
    await press('confirm');
    expect(screen.getAllByTestId('question-error')).toHaveLength(1);
    expect(declined).not.toHaveBeenCalled();
    await choose(HERE, 'village');
    expect(screen.queryByText('Choose the village.')).toBeNull();
    await press('confirm');
    expect(await keptOn(phone)).toEqual({ drafts: [], counted: counted(HERE) });
  });

  it('never takes the old one while a new one is only half chosen', async () => {
    const { phone } = await changedMind();
    await press('next');
    await press('change-place');
    await choose(THERE, 'district');
    await press('confirm');
    expect(isAsked()).toBe(true);
    expect(screen.getByTestId('question-error')).toBeOnTheScreen();
    expect(await keptOn(phone)).toMatchObject({ drafts: [{}], counted: [] });
    // The levels below it are of the new district.
    const [taluk] = list('taluk', THERE.district_id);
    await press('place-taluk');
    expect(screen.getByTestId(`choice-${taluk?.id}`)).toBeOnTheScreen();
  });
});

describe('what a finger or the phone does', () => {
  it('a double tap on Next does not confirm a village that nobody has seen', async () => {
    const { phone } = await changedMind();
    holdTime();
    await press('next');
    await press('confirm');
    expect(isAsked()).toBe(true);
    expect(await keptOn(phone)).toMatchObject({ drafts: [{}], counted: [] });
    isHeld = false;
    await press('confirm');
    expect(await keptOn(phone)).toEqual({ drafts: [], counted: counted(HERE) });
  });

  it.each([
    ['broken', /^Could not note this\.This family is not counted\. Please try again\./],
    ['full', /^This phone is full\.This family is not counted\. Please try again\./],
  ] as const)('a phone that is %s says so, and the village stays chosen', async (how, words) => {
    const { phone } = await changedMind();
    await press('next');
    await press('change-place');
    await choose(THERE, 'district', 'taluk', 'hobli', 'village');
    const before = await keptOn(phone);
    setFault(phone, how);
    await press('confirm');
    expect(screen.getByTestId('state-error')).toHaveTextContent(words);
    expect(screen.queryByTestId('confirm')).toBeNull();
    expect(await keptOn(phone)).toEqual(before);
    await press('back');
    expect(screen.getByTestId('village')).toHaveTextContent(nameOf(THERE.village_id));
    await press('confirm');
    setFault(phone, 'none');
    await press('retry');
    expect(await keptOn(phone)).toEqual({ drafts: [], counted: counted(THERE) });
  });
});
