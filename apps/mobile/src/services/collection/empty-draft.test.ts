/** @jest-environment node */
import { VERSION_2 } from '@/services/form-engine/testing';
import { PhoneFolder } from '@/storage/node/phone';

import { appOn, familyOf, fillUpTo, lastSaved, quiet } from './testing';

const { household, people } = familyOf(1);
/** Version 2 must have the land, and asks one question more. */
const FAMILY = { household: { ...household, land: 'none' }, people };
const startsAt = '2027-02-01T00:00:00Z';

it.each(['published', 'withdrawn'] as const)(
  'a form that was only opened when the app ended is no household of its version, now %s',
  async (status) => {
    const phone = new PhoneFolder();
    // Add household is pressed, nothing is answered, and the system ends the app.
    await (await appOn(phone)).flow.start();
    await quiet();

    const app = await appOn(phone);
    const { flow, store, world } = app;
    world.versions = [
      ...world.versions.map((held) => ({ ...held, status })),
      { versionNo: 2, status: 'published', startsAt, definition: VERSION_2 },
    ];
    await flow.start();
    expect(flow.state()).toMatchObject({ page: 'meeting', atHome: null });
    expect(flow.state().definition?.version_no).toBe(2);
    await fillUpTo(app, 'added', FAMILY);
    flow.answer('q001', 'yes');
    await fillUpTo(app, 'review', FAMILY);
    await flow.save();
    expect((await lastSaved(store)).form_version).toBe(2);
    expect(await store.listDrafts()).toEqual([]);
  },
);
