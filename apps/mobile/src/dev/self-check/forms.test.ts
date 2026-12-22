/** @jest-environment node */
import type { HeldDefinitions } from '@/services/form-engine/definitions/store';
import { formText } from '@/services/form-engine/definitions/testing';
import type { StoredVersion } from '@/services/form-engine/understand';

import { formsSection } from './forms';

let mockHeld: readonly StoredVersion[] = [];
jest.mock('@/services/local-store', () => ({
  localStore: {
    forms: (): Pick<HeldDefinitions, 'versions'> => ({ versions: () => mockHeld }),
  },
}));

const said = async () =>
  Object.fromEntries(
    (await formsSection.lines(() => true)).map(({ id, value, ok }) => [id, [value, ok]]),
  );

const version = (
  versionNo: number,
  status: StoredVersion['status'],
  text = formText(versionNo),
): StoredVersion => ({
  ...{ versionNo, status, startsAt: '2026-12-01T00:00:00Z' },
  definition: JSON.parse(text) as unknown,
});

it('names every version of the form that is held, with its state', async () => {
  mockHeld = [version(1, 'published')];
  expect(await said()).toEqual({ held: ['1 published', null], 'not-understood': ['none', true] });
  mockHeld = [version(3, 'testing'), version(1, 'published'), version(2, 'withdrawn')];
  expect((await said())['held']).toEqual(['1 published, 2 withdrawn, 3 testing', null]);
});

it('says which newer versions wait for a newer app', async () => {
  const newer = (versionNo: number) => formText(versionNo).replace('"format": 1', '"format": 2');
  mockHeld = [version(1, 'published'), version(2, 'published', newer(2))];
  expect(await said()).toEqual({
    held: ['1 published, 2 published', null],
    'not-understood': ['2', false],
  });
});
