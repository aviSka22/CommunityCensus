import { VERSION_1 } from '@/services/form-engine/testing';
import { NOW } from '@/services/record-store/testing';
import { nodeRandom } from '@/storage/node';

import { createDesk } from './desk';
import { createTiming } from './timing';
import type { CollectionRecords } from './types';

/** A form that is open, of a family of which the name of its head is known. */
function openDesk() {
  const desk = createDesk({
    records: () => null,
    forms: () => ({ versions: () => [], get: () => null }),
    freeBytes: () => 0,
    clock: { now: () => NOW },
    random: nodeRandom,
    timing: createTiming(() => 0),
    lookups: {},
  });
  desk.form = {
    records: {} as CollectionRecords,
    draftId: 'draft',
    baseRev: 0,
    definition: VERSION_1,
    headId: 'head',
  };
  desk.set({ stage: 'form' });
  desk.show({ answers: { head_name: 'Sample' }, persons: [] });
  return desk;
}

it('writes nothing of a family while its village is asked, also not what comes by itself', async () => {
  const desk = openDesk();
  const written: string[] = [];
  const keep = (what: string) => desk.keep(() => Promise.resolve(void written.push(what)));
  desk.set({ stage: 'declining' });
  keep('late');
  expect(await desk.settle()).toBe(true);
  expect(written).toEqual([]);
  // The member went back to the notice.
  desk.set({ stage: 'form' });
  keep('after');
  expect(await desk.settle()).toBe(true);
  expect(written).toEqual(['after']);
});

it('holds no word of a family once its form is closed', () => {
  const desk = openDesk();
  expect(JSON.stringify([desk.content(), desk.state()])).toContain('Sample');
  desk.leave();
  expect(desk.form).toBeNull();
  expect(JSON.stringify([desk.content(), desk.state()])).not.toContain('Sample');
});
