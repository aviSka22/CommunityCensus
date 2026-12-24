/** @jest-environment node */
import type { RecordContent } from '@/services/record-store/types';
import { PhoneFolder } from '@/storage/node/phone';

import { appOn, fillUpTo, type App } from './testing';

const LATER = new Date('2027-03-09T08:20:00Z');
const NEW_NAME = 'ಬದಲಾದ ಹೆಸರು';

/** What the bytes of one revision of a household say. */
async function said({ store }: App, recordId: string, rev: number): Promise<RecordContent> {
  const revision = await store.readRevision(recordId, rev);
  if (revision === null) throw new Error(`There is no revision ${rev}.`);
  return JSON.parse(new TextDecoder().decode(revision.bytes)) as RecordContent;
}

/** One household was saved, and its Change was pressed the day after. */
async function withChange() {
  const app = await appOn(new PhoneFolder());
  const { flow, store, world } = app;
  await fillUpTo(app, 'review');
  await flow.save();
  await flow.close();
  const [household] = await store.listRecords();
  const id = household?.id ?? '';
  world.now = LATER;
  await store.openChangeDraft(id);
  await flow.start();
  return { app, id, first: await said(app, id, 1) };
}

describe('a saved household that is opened again to be changed', () => {
  it('goes through the form of every other household, and its Save is the next revision', async () => {
    const { app, id, first } = await withChange();
    const { flow, store } = app;
    await flow.resume(id);
    expect(flow.state()).toMatchObject({
      ...{ stage: 'form', page: 'review', answers: first.answers, persons: first.persons },
      problems: [],
    });

    flow.change('household', 'head_name');
    flow.answer('head_name', NEW_NAME);
    await flow.next();
    expect(flow.state()).toMatchObject({ page: 'review', problems: [] });
    await flow.save();
    expect(flow.state()).toMatchObject({
      stage: 'saved',
      saved: { reference: first.reference },
    });

    // Consent, place and location are those of the visit. Nobody is asked for them again.
    const [head, ...others] = first.persons;
    expect(await said(app, id, 2)).toEqual({
      ...first,
      ...{ rev: 2, saved_at: '2027-03-09T08:20:00Z' },
      answers: { ...first.answers, head_name: NEW_NAME },
      persons: [{ ...head, answers: { ...head?.answers, name: NEW_NAME } }, ...others],
    });
    expect(await said(app, id, 1)).toEqual(first);
    expect(await store.listDrafts()).toEqual([]);
    expect(await store.listRecords()).toMatchObject([{ id, latestRev: 2, state: 'saved' }]);
  });

  it('is as it was where the form is left and the change is discarded', async () => {
    const { app, id, first } = await withChange();
    const { flow, store } = app;
    await flow.resume(id);
    flow.change('household', 'head_name');
    flow.answer('head_name', NEW_NAME);
    await flow.close();
    const [change, ...more] = await store.listDrafts();
    expect(more).toEqual([]);
    expect(change).toMatchObject({ recordId: id, baseRev: 1 });
    // A draft has the name of the head once, on their card.
    expect(change?.persons[0]?.answers['name']).toBe(NEW_NAME);
    await store.discardChangeDraft(id);
    expect(await store.listDrafts()).toEqual([]);
    expect(await store.listRecords()).toMatchObject([{ id, latestRev: 1, state: 'saved' }]);
    expect(await said(app, id, 1)).toEqual(first);
  });
});
