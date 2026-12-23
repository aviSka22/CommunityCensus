import { AppState } from 'react-native';

import type * as AppOpenModule from './index';

const mockSince = jest.fn(() => 1234);
let mockVariant = 'preview';
jest.mock('@/services/app-info', () => ({ readAppInfo: () => ({ variant: mockVariant }) }));
jest.mock('../../../modules/process-start', () => ({ sinceProcessStart: () => mockSince() }));

/** The app of this variant, just started. */
function start(variant: string) {
  mockVariant = variant;
  let started: typeof AppOpenModule | undefined;
  jest.isolateModules(() => {
    started = jest.requireActual<typeof AppOpenModule>('./index');
  });
  if (started === undefined) throw new Error('It did not start.');
  return started.appOpen;
}

it('times nothing and keeps nothing in the app as members have it', () => {
  const members = start('production');
  members.drawn();
  expect(members.taken()).toEqual([]);
  expect(mockSince).not.toHaveBeenCalled();
});

it('times no start that the phone made in the background, where Home stands before nobody', () => {
  const app = start('preview');
  const before = app.taken();
  mockSince.mockClear();
  const { currentState } = AppState;
  Object.assign(AppState, { currentState: 'background' });
  app.drawn();
  Object.assign(AppState, { currentState });
  // Whoever opens it later finds it running.
  app.drawn();
  expect(mockSince).not.toHaveBeenCalled();
  expect(app.taken()).toEqual(before);
});

it.each(['development', 'preview'])('keeps the time of a %s build', (variant) => {
  const app = start(variant);
  const before = app.taken().length;
  app.drawn();
  expect(app.taken().slice(before)).toEqual([1234]);
});
