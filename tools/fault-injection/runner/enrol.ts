/** A family of the fixtures, entered as a member enters it: the app's own form asks and checks. */
import assert from 'node:assert/strict';

import { fillForm, givenFamily } from '@/dev/fill/fill-form';
import { createCollection } from '@/services/collection/flow';
import { villageAt } from '@/services/collection/testing';
import { createTiming } from '@/services/collection/timing';
import { APP_FORM_ONLY } from '@/services/form-engine/definitions/store';
import { FakeLocation } from '@/services/location/testing';
import { placesIn } from '@/services/places/testing';
import type { RecordStore } from '@/services/record-store/store';
import type { RecordContent } from '@/services/record-store/types';
import { nodeRandom } from '@/storage/node';

const PLENTY = 1e9;

/** From the first page to Save. Gives what the bytes of the household say. */
export async function enrolIn(store: RecordStore, family: string): Promise<RecordContent> {
  const given = givenFamily(family);
  assert.ok(given, `there is no family "${family}"`);
  const places = placesIn(() => [villageAt(given.place, 1)]);
  const form = createCollection({
    records: () => store,
    ownBeside: () => 0,
    forms: () => APP_FORM_ONLY,
    freeBytes: () => PLENTY,
    clock: { now: () => new Date() },
    random: nodeRandom,
    timing: createTiming(() => performance.now()),
    places,
    recentPlaces: () => ({ inTaluk: () => Promise.resolve([]), note: () => Promise.resolve() }),
    location: new FakeLocation(),
    askOnline: () => Promise.resolve(null),
  });
  assert.equal(await fillForm(form, places, given), 'filled');
  await form.save();
  const { saved } = form.state();
  const record = (await store.listRecords()).find(
    ({ reference }) => reference === saved?.reference,
  );
  const revision = record && (await store.readRevision(record.id, 1));
  assert.ok(revision, 'it was not saved');
  return JSON.parse(new TextDecoder().decode(revision.bytes)) as RecordContent;
}
