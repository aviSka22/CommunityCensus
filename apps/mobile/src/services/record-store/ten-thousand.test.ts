/** @jest-environment node */
import { createHash } from 'node:crypto';

import { PhoneFolder } from '@/storage/node/phone';

import { finalOf, openStoreOn, PLACE, syntheticHouseholds } from './testing';
import type { Answers, RecordContent } from './types';

const COUNT = 10_000;

it('saves 10,000 households, each with the hash of its own bytes and the next reference', async () => {
  const phone = new PhoneFolder();
  const { store, member } = await openStoreOn(phone);
  for (const { mobile, members } of syntheticHouseholds(COUNT)) {
    const { recordId } = await store.createDraft(1, 'meeting');
    await store.putPlace(recordId, PLACE);
    const persons: Record<string, Answers> = {};
    for (const { name_kn: name, relation, gender, age } of members) {
      persons[await store.addPerson(recordId)] = { name, relation, gender, birth: { age } };
    }
    await store.save(
      recordId,
      finalOf({ head_name: members[0]?.name_kn ?? null, mobile, income_band: null }, persons),
    );
  }

  const records = [...(await store.listRecords())].reverse();
  expect(records.map(({ reference }) => reference)).toEqual(
    Array.from({ length: COUNT }, (_, at) => `K7FM-${String(at + 1).padStart(4, '0')}`),
  );

  // Counted again here, with another reader and another hash function than the store's own.
  let looked = 0;
  let mismatches = 0;
  for (const { id, reference } of records) {
    const [row] = await member.database.all<{ bytes: Uint8Array; hash: string }>(
      'SELECT bytes, hash FROM revision WHERE record_id = ?',
      id,
    );
    const bytes = row?.bytes ?? new Uint8Array();
    const content = JSON.parse(new TextDecoder().decode(bytes)) as RecordContent;
    const isRight =
      createHash('sha256').update(bytes).digest('hex') === row?.hash &&
      content.record_id === id &&
      content.reference === reference;
    looked += 1;
    if (!isRight) mismatches += 1;
  }
  expect({ looked, mismatches }).toEqual({ looked: COUNT, mismatches: 0 });
  expect(await store.verifyAllHashes()).toEqual({ looked: COUNT, wrong: [] });
  expect(await store.countWaiting()).toBe(COUNT);
}, 300_000);
