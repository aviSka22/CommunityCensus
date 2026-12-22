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

it.each(['development', 'preview'])('keeps the time of a %s build', (variant) => {
  const app = start(variant);
  const before = app.taken().length;
  app.drawn();
  expect(app.taken().slice(before)).toEqual([1234]);
});
