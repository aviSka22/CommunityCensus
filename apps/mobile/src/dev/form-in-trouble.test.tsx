import { screen } from '@testing-library/react-native';
import { ScrollView, View } from 'react-native';

import { SECOND_TAP_MS } from '@/design-system/base/second-tap';
import { appOn } from '@/services/collection/testing';
import { failing, PhoneFolder } from '@/storage/node/phone';

import { answer, draw, openForm, press } from './form-on-phone';
import { pageMoved } from './render';

/** What the pages do, and no other test would notice if they did not: found by planted faults. */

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

const FULL = 13;
const BROKEN = 10;

describe('what the member is told when the phone', () => {
  it.each([
    ['is broken', BROKEN, 'Could not start a new family.', 'Nothing was lost.'],
    ['is full', FULL, 'This phone is full.', 'Nothing was lost. Free some space and try again.'],
  ])('%s and opens no form', async (_how, code, what, safe) => {
    const phone = new PhoneFolder();
    const app = await appOn(phone);
    phone.fault = failing(/INSERT|UPDATE|DELETE/, code);
    await app.flow.start();
    await draw(app);
    expect(screen.getByTestId('state-error')).toHaveTextContent(`${what}${safe}Try again`);
  });

  it.each([
    ['is broken', BROKEN, 'Could not keep this answer.', 'Your earlier answers are safe.'],
    [
      'is full',
      FULL,
      'This phone is full.',
      'Your earlier answers are safe. Free some space and try again.',
    ],
  ])('%s and does not keep an answer', async (_how, code, what, safe) => {
    const { phone } = await openForm({ at: 'household' });
    phone.fault = failing(/INSERT|UPDATE|DELETE/, code);
    await answer('ration_card', 'apl');
    expect(screen.getByTestId('state-error')).toHaveTextContent(`${what}${safe}Try again`);
  });

  it.each([
    ['is broken', BROKEN, 'Could not note this.', 'Nothing was changed. Please try again.'],
    ['is full', FULL, 'This phone is full.', 'Nothing was changed. Free some space and try again.'],
  ])('%s and does not erase what a family did not agree to', async (_how, code, what, safe) => {
    const { phone } = await openForm({ at: 'review' });
    await press('review-consent_count');
    await answer('consent_count', 'no');
    await press('next');
    phone.fault = failing(/INSERT|UPDATE|DELETE/, code);
    await press('confirm');
    expect(screen.getByTestId('state-error')).toHaveTextContent(`${what}${safe}Try again`);
  });

  it.each([
    ['is broken', BROKEN, 'Not saved yet.', 'Nothing is lost. Your answers are kept as a draft.'],
    [
      'is full',
      FULL,
      'This phone is full.',
      'Your answers are kept as a draft. Free some space and try again.',
    ],
  ])('%s and does not save', async (_how, code, what, safe) => {
    const { phone } = await openForm({ at: 'review' });
    phone.fault = failing(/INSERT|UPDATE|DELETE/, code);
    await press('save');
    expect(screen.getByTestId('state-error')).toHaveTextContent(`${what}${safe}Try again`);
  });
});

it('a card that is opened comes to the top of the page, and one that folds moves nothing', async () => {
  await openForm({ at: 'members', isFilled: true });
  const scrolled = jest.spyOn(ScrollView.prototype, 'scrollTo');
  jest.spyOn(View.prototype, 'measureLayout').mockImplementation((_to, tell) => {
    (tell as (x: number, y: number) => void)(0, 640);
  });
  await press('card-3-head');
  await pageMoved();
  expect(scrolled).toHaveBeenCalledTimes(1);
  await press('card-3-head');
  await pageMoved();
  expect(scrolled).toHaveBeenCalledTimes(1);
});
