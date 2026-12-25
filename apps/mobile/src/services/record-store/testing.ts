import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { OpenMember } from '@/storage/member-files';
import type { Step } from '@/storage/migrations/runner';
import { STEPS } from '@/storage/migrations/steps';
import { nodeRandom, nodeSha256 } from '@/storage/node';
import { mustBeOpen, type PhoneFolder } from '@/storage/node/phone';
import type { Clock } from '@/storage/ports';

import type { Outgoing } from './sending';
import { openRecordStore, type RecordStore } from './store';
import type { Answers, FinalAnswers, Place, Saved } from './types';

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

/** Starts the app on this phone and opens the store of one member. An older app has fewer steps. */
export async function openStoreOn(
  phone: PhoneFolder,
  memberId = ANNA,
  steps: readonly Step[] = STEPS,
  clock: Clock = { now: () => NOW },
) {
  const { index, members } = await phone.start(steps);
  const member = mustBeOpen(await members.open(memberId));
  const store = await openRecordStore({
    member,
    memberId,
    device: PHONE,
    app: { build: 42, version: '0.1.0' },
    clock,
    random: nodeRandom,
    sha256: nodeSha256,
  });
  return { index, member, store };
}

/** The file of a member alone, as it was left: no store has stood on it since. */
export async function openFileOn(phone: PhoneFolder, memberId = ANNA): Promise<OpenMember> {
  const { members } = await phone.start(STEPS);
  return mustBeOpen(await members.open(memberId));
}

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

/** Of a family that agreed to be counted: no other one is saved. */
export const finalOf = (answers: Answers, persons: FinalAnswers['persons'] = {}): FinalAnswers => ({
  answers: { consent_count: 'yes', ...answers },
  persons,
  consent: { at: '2027-03-08T05:40:12Z', notice_version: 1 },
  location: { reason: 'rule_off' },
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

/** Saves a filled-in form. The same household gives another record each time. */
export async function saveOne(store: RecordStore, household: SyntheticHousehold): Promise<Saved> {
  const { draftId, final } = await fillIn(store, household);
  return store.save(draftId, final);
}

/** A household that says nothing but its place, where what it says does not matter. */
export async function saveAny(store: RecordStore): Promise<Saved> {
  const { recordId } = await store.createDraft(1, 'meeting');
  await store.putPlace(recordId, PLACE);
  return store.save(recordId, finalOf({}));
}

/** A change saved as the next revision. No screen of this build makes one yet. */
export async function saveChange(member: OpenMember, recordId: string): Promise<Outgoing> {
  return member.database.write(async (transaction) => {
    const [{ rev = 0 } = {}] = await transaction.all<{ rev: number }>(
      'UPDATE record SET latest_rev = latest_rev + 1 WHERE id = ? RETURNING latest_rev AS rev',
      recordId,
    );
    const bytes = new TextEncoder().encode(JSON.stringify({ record_id: recordId, rev }));
    const hash = createHash('sha256').update(bytes).digest('hex');
    await transaction.run(
      `INSERT INTO revision (record_id, rev, bytes, hash, form_version, saved_at)
       VALUES (?, ?, ?, ?, 1, '2027-03-08T05:50:00Z')`,
      recordId,
      rev,
      bytes,
      hash,
    );
    return { recordId, rev, hash, bytes };
  });
}

/**
 * A draft that names the revision before it, as the change of a saved household is one: here with
 * the words of the only draft in the file. No screen of this build begins one yet (S16).
 */
export function copyAsChange({ database }: OpenMember, recordId: string): Promise<void> {
  const others =
    'form_version, step, answers, place, location, consent_at, created_at, updated_at, position';
  return database.write((transaction) =>
    transaction.run(
      `INSERT INTO draft (record_id, base_rev, ${others}) SELECT ?, 1, ${others} FROM draft`,
      recordId,
    ),
  );
}

/** Everything that sending may touch, as it stands on the storage. */
export async function rowsOf({ database, structure }: OpenMember) {
  const all = (table: string) => database.all<Record<string, unknown>>(`SELECT * FROM ${table}`);
  return {
    records: await all('record'),
    revisions: await all('revision'),
    receipts: await all('receipt'),
    attempts: structure < 2 ? [] : await all('sync_attempt'),
    status: Object.fromEntries((await all('phone_status')).map(({ key, value }) => [key, value])),
  };
}

/** Every row of a table, as it stands on the storage. */
export const rowsIn = ({ database }: OpenMember, table: string) =>
  database.all<Record<string, unknown>>(`SELECT * FROM ${table} ORDER BY rowid`);

/** Which of these stand anywhere in the bytes of the phone's files: databases, logs and all else. */
export function foundIn(phone: PhoneFolder, words: readonly string[]): string[] {
  const files = readdirSync(phone.folder).map((name) => readFileSync(join(phone.folder, name)));
  return words.filter((word) => files.some((bytes) => bytes.includes(Buffer.from(word, 'utf8'))));
}

/**
 * Ends the app at one step of `act` after another, each time on a phone in the same state, and
 * then lets it come to its end. `afterwards` is given each phone as it was left, with the steps that
 * were done. Says how often the app was ended.
 */
export async function killedAtEachStep<Opened>(
  prepared: PhoneFolder,
  open: (phone: PhoneFolder) => Promise<Opened>,
  act: (opened: Opened) => Promise<unknown>,
  afterwards: (phone: PhoneFolder, done: readonly string[]) => Promise<void>,
  fault: (step: string) => void = () => undefined,
): Promise<number> {
  for (let at = 0; ; at += 1) {
    const phone = prepared.twin();
    const opened = await open(phone);
    const done: string[] = [];
    let isKilled = false;
    phone.fault = (step) => {
      if (done.length === at) {
        isKilled = true;
        phone.kill();
      }
      done.push(step);
      fault(step);
    };
    await act(opened).catch(() => undefined);
    phone.fault = () => undefined;
    await afterwards(phone, done);
    if (!isKilled) return at;
  }
}

/** Picks as if by chance, and the same for the same seed (mulberry32). */
export function chance(seed: number) {
  let state = seed;
  return <T>(from: readonly T[]): T => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return from[((mixed ^ (mixed >>> 14)) >>> 0) % from.length] as T;
  };
}
