import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import Ajv2020 from 'ajv/dist/2020';

import { nodeRandom, nodeSha256 } from '@/storage/node';
import { mustBeOpen, type PhoneFolder } from '@/storage/node/phone';

import { openRecordStore, type RecordStore } from './store';
import type { Answers, FinalAnswers, Place } from './types';

/** For the tests of this service and of those above it. */
export const ANNA = '5f0c9b52-8a6b-4f3e-9d0f-2f6f3f0a1b01';
export const BINA = '5f0c9b52-8a6b-4f3e-9d0f-2f6f3f0a1b02';
export const PHONE = { id: '7a1d3c84-1b52-4f0a-8d5e-6c9b0e2f4a11', code: 'K7FM' };
export const PLACE: Place = {
  district_id: '11111111-0000-5000-8000-000000000001',
  taluk_id: '11111111-0000-5000-8000-000000000002',
  hobli_id: '11111111-0000-5000-8000-000000000003',
  village_id: '11111111-0000-5000-8000-000000000004',
};
export const NOW = new Date('2027-03-08T05:46:03.250Z');

/** Starts the app on this phone and opens the store of one member. */
export async function openStoreOn(phone: PhoneFolder, memberId = ANNA) {
  const { index, members } = await phone.start();
  const member = mustBeOpen(await members.open(memberId));
  const store = await openRecordStore({
    member,
    memberId,
    device: PHONE,
    app: { build: 42, version: '0.1.0' },
    clock: { now: () => NOW },
    random: nodeRandom,
    sha256: nodeSha256,
  });
  return { index, member, store };
}

const REFERENCE = join(__dirname, '../../../../../data/reference');
/** Whether the content of a record is what the schema of byte format 1 asks for. */
export const isFormatOne = new Ajv2020().compile(
  JSON.parse(readFileSync(join(REFERENCE, 'record-format/format-1.schema.json'), 'utf8')) as object,
);

export interface SyntheticHousehold {
  readonly mobile: string;
  readonly members: readonly {
    readonly relation: string;
    readonly gender: string;
    readonly name_kn: string;
    readonly age: number;
  }[];
}

/** From the one generator of synthetic data. The same seed gives the same households. */
export function syntheticHouseholds(count: number, seed = 6): SyntheticHousehold[] {
  const tool = join(__dirname, '../../../../../tools/synthetic/generate');
  const lines = execFileSync('python3', [tool, '--seed', `${seed}`, '--count', `${count}`], {
    encoding: 'utf8',
    maxBuffer: 1e9,
  });
  return lines
    .trimEnd()
    .split('\n')
    .map((line) => JSON.parse(line) as SyntheticHousehold);
}

export const finalOf = (answers: Answers, persons: FinalAnswers['persons'] = {}): FinalAnswers => ({
  answers,
  persons,
  consent: { at: '2027-03-08T05:40:12Z', notice_version: 1 },
  flags: [],
  atHome: 'yes',
});

/** A filled-in form, ready to be saved: every answer goes through the draft. */
export async function fillIn(
  store: RecordStore,
  household: SyntheticHousehold,
): Promise<{
  readonly draftId: string;
  readonly final: FinalAnswers;
}> {
  const { recordId: draftId } = await store.createDraft(1, 'meeting');
  await store.putPlace(draftId, PLACE);
  await store.putAnswer(draftId, null, 'head_name', household.members[0]?.name_kn ?? null);
  await store.putAnswer(draftId, null, 'mobile', household.mobile);
  for (const { relation, name_kn: name, age } of household.members) {
    const personId = await store.addPerson(draftId);
    await store.putAnswer(draftId, personId, 'name', name);
    await store.putAnswer(draftId, personId, 'relation', relation);
    await store.putAnswer(draftId, personId, 'birth', { age });
  }
  const draft = await store.getDraft(draftId);
  if (draft === null) throw new Error('The draft is not there.');
  return {
    draftId,
    final: finalOf(
      draft.answers,
      Object.fromEntries(draft.persons.map(({ id, answers }) => [id, answers])),
    ),
  };
}
