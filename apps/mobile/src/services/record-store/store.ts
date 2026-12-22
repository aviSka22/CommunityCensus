import { normaliseForSave } from '@/services/text/normalise';
import type { Transaction } from '@/storage/database';
import { countWaiting, type OpenMember } from '@/storage/member-files';
import { StorageError, type Clock, type Random, type Sha256 } from '@/storage/ports';
import { verifyHashes } from '@/storage/verify-hashes';

import { hashOf } from './hash';
import { move } from './moves';
import { readStatus, writeStatus } from './phone-status';
import { nextCount, referenceOf } from './reference';
import { createSending, type Sending } from './sending';
import { BYTE_FORMAT, NotRecordable, recordBytes } from './serialise';
import type {
  Answer,
  Answers,
  Draft,
  FinalAnswers,
  Person,
  Place,
  Revision,
  Saved,
  SavedRecord,
  YesOrNo,
} from './types';

export type RecordStoreTrouble =
  /** The phone has no space left. The draft is as it was. */
  | 'storage_full'
  /** The storage failed in another way. The draft is as it was. */
  | 'storage_failed'
  /** There is neither a draft nor a record with this ID. */
  | 'not_there'
  /** The place is missing, or the content is not the record's format: a fault in the app. */
  | 'not_recordable';

export class RecordStoreError extends Error {
  readonly trouble: RecordStoreTrouble;

  constructor(trouble: RecordStoreTrouble) {
    super(`record store: ${trouble}`);
    this.name = 'RecordStoreError';
    this.trouble = trouble;
  }
}

/** A draft came, went or changed. A record came or changed its state. `saved` is told last. */
export type Changed = 'drafts' | 'records' | 'saved';

export interface RecordStoreParts {
  readonly member: OpenMember;
  readonly memberId: string;
  /** As the server named this phone at the sign-in. */
  readonly device: { readonly id: string; readonly code: string };
  readonly app: { readonly build: number; readonly version: string };
  readonly clock: Clock;
  readonly random: Random;
  readonly sha256: Sha256;
}

export interface RecordStore {
  /** Whose households these are. */
  readonly memberId: string;
  createDraft(formVersion: number, step: string): Promise<Draft>;
  /** Of the household, or of one person in the draft. */
  putAnswer(draftId: string, personId: string | null, code: string, answer: Answer): Promise<void>;
  putPlace(draftId: string, place: Place): Promise<void>;
  /** Where the form stands, and the two things it notes that are no answers to its questions. */
  putProgress(
    draftId: string,
    progress: {
      readonly step?: string;
      readonly atHome?: YesOrNo;
      readonly consentAt?: string;
    },
  ): Promise<void>;
  /** At the end of the list. Gives the new person's ID. */
  addPerson(draftId: string): Promise<string>;
  removePerson(draftId: string, personId: string): Promise<void>;
  getDraft(draftId: string): Promise<Draft | null>;
  /** The newest first. */
  listDrafts(): Promise<readonly Draft[]>;
  /** Only a draft with no answer and no person in it. Says whether it is gone. */
  eraseEmptyDraft(draftId: string): Promise<boolean>;
  /** The family does not agree to be counted, so nothing about it stays, whatever was written. */
  forgetDeclined(draftId: string): Promise<void>;
  /** Once this returns the household is on the storage for good, and its draft is closed. */
  save(draftId: string, final: FinalAnswers): Promise<Saved>;
  getRecord(recordId: string): Promise<SavedRecord | null>;
  /** The newest first. */
  listRecords(): Promise<readonly SavedRecord[]>;
  /** Saved households without a receipt. */
  countWaiting(): Promise<number>;
  countByState(): Promise<Readonly<Record<SavedRecord['state'], number>>>;
  readRevision(recordId: string, rev: number): Promise<Revision | null>;
  verifyAllHashes(): ReturnType<typeof verifyHashes>;
  /** The place of the last household saved. */
  lastPlace(): Promise<Place | null>;
  /** For the sender, and for nobody else. */
  readonly sending: Sending;
  subscribe(listener: (what: Changed) => void): () => void;
}

/** The answers column of a draft. */
interface Given {
  readonly answers: Answers;
  readonly persons: readonly Person[];
  readonly atHome: YesOrNo | null;
}

interface DraftRow {
  readonly recordId: string;
  readonly baseRev: number;
  readonly formVersion: number;
  readonly step: string;
  readonly answers: string;
  readonly place: string | null;
  readonly consentAt: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

const DRAFTS = `SELECT record_id AS recordId, base_rev AS baseRev, form_version AS formVersion, step,
  answers, place, consent_at AS consentAt, created_at AS createdAt, updated_at AS updatedAt
  FROM draft`;
const REVISIONS = `SELECT record_id AS recordId, rev, bytes, hash, form_version AS formVersion,
  saved_at AS savedAt FROM revision`;
const RECORDS = `SELECT id, reference, state, latest_rev AS latestRev, head_name AS headName,
  village_id AS villageId, first_saved_at AS firstSavedAt, last_saved_at AS lastSavedAt FROM record`;

const asDraft = ({ baseRev: _baseRev, answers, place, ...row }: DraftRow): Draft => ({
  ...row,
  ...(JSON.parse(answers) as Given),
  place: place === null ? null : (JSON.parse(place) as Place),
});

/** The households of one member on this phone. It runs without a phone: every part is given. */
export async function openRecordStore(parts: RecordStoreParts): Promise<RecordStore> {
  const { member, memberId, device, app, clock, random, sha256 } = parts;
  const { database } = member;
  const listeners = new Set<(what: Changed) => void>();
  const tell = (what: Changed) => listeners.forEach((listener) => listener(what));
  const now = () => `${clock.now().toISOString().slice(0, 19)}Z`;

  /** Everything or nothing, and its failure in the store's own words. */
  async function write<T>(work: (transaction: Transaction) => Promise<T>): Promise<T> {
    try {
      return await database.write(work);
    } catch (error) {
      if (error instanceof NotRecordable) throw new RecordStoreError('not_recordable');
      if (!(error instanceof StorageError)) throw error;
      throw new RecordStoreError(error.trouble === 'full' ? 'storage_full' : 'storage_failed');
    }
  }

  async function draftIn(from: Pick<Transaction, 'all'>, draftId: string): Promise<Draft | null> {
    const [row] = await from.all<DraftRow>(`${DRAFTS} WHERE record_id = ?`, draftId);
    return row === undefined ? null : asDraft(row);
  }

  async function changeDraft(draftId: string, change: (draft: Draft) => Draft): Promise<void> {
    await write(async (transaction) => {
      const draft = await draftIn(transaction, draftId);
      if (draft === null) throw new RecordStoreError('not_there');
      const { step, answers, persons, atHome, place, consentAt } = change(draft);
      const given: Given = { answers, persons, atHome };
      await transaction.run(
        `UPDATE draft SET step = ?, answers = ?, place = ?, consent_at = ?, updated_at = ?
         WHERE record_id = ?`,
        step,
        JSON.stringify(given),
        place && JSON.stringify(place),
        consentAt,
        now(),
        draftId,
      );
    });
    tell('drafts');
  }

  async function savedBefore(transaction: Transaction, recordId: string): Promise<Saved> {
    const [saved] = await transaction.all<Saved>(
      `SELECT r.record_id AS recordId, r.rev, r.bytes, r.hash, r.form_version AS formVersion,
         r.saved_at AS savedAt, record.reference
       FROM record JOIN revision r ON r.record_id = record.id AND r.rev = record.latest_rev
       WHERE record.id = ?`,
      recordId,
    );
    if (saved === undefined) throw new RecordStoreError('not_there');
    return saved;
  }

  async function saveIn(
    transaction: Transaction,
    draft: Draft,
    final: FinalAnswers,
  ): Promise<Saved> {
    const { recordId, formVersion, place, persons } = draft;
    if (place === null) throw new RecordStoreError('not_recordable');
    const state = move('draft', 'saved');
    const count = await nextCount(
      Number(await readStatus(transaction, 'ref_counter')),
      member.references,
    );
    const reference = referenceOf(device.code, count);
    const savedAt = now();
    const rev = 1;
    const bytes = recordBytes({
      format: BYTE_FORMAT,
      record_id: recordId,
      rev,
      reference,
      form_version: formVersion,
      member_id: memberId,
      device_id: device.id,
      app,
      saved_at: savedAt,
      consent: final.consent,
      place,
      answers: final.answers,
      persons: persons.map(({ id }) => {
        const answers = final.persons[id];
        if (answers === undefined) throw new RecordStoreError('not_recordable');
        return { id, answers };
      }),
      // The location rule is off until S15, which keeps the reading in the draft.
      location: { reason: 'rule_off' },
      flags: final.flags,
      at_home: final.atHome,
    });
    const hash = await hashOf(sha256, bytes);
    const headName = final.answers['head_name'];

    await transaction.run(
      `INSERT INTO record (id, reference, state, latest_rev, form_version, head_name, village_id,
         first_saved_at, last_saved_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      recordId,
      reference,
      state,
      rev,
      formVersion,
      typeof headName === 'string' ? normaliseForSave(headName) : null,
      place.village_id,
      savedAt,
      savedAt,
    );
    await transaction.run(
      `INSERT INTO revision (record_id, rev, bytes, hash, form_version, saved_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      recordId,
      rev,
      bytes,
      hash,
      formVersion,
      savedAt,
    );
    await transaction.run('DELETE FROM draft WHERE record_id = ?', recordId);
    await writeStatus(transaction, 'ref_counter', String(count));
    await writeStatus(transaction, 'last_place', JSON.stringify(place));
    return { recordId, rev, bytes, hash, formVersion, savedAt, reference };
  }

  await write(async (transaction) => {
    const known = {
      device_code: device.code,
      byte_format: String(BYTE_FORMAT),
      // Written before the first reservation, so that a crash after it leaves no second gap.
      ref_counter:
        (await readStatus(transaction, 'ref_counter')) ?? String(member.references.usedTo),
    };
    for (const [key, value] of Object.entries(known)) {
      if ((await readStatus(transaction, key)) !== value) {
        await writeStatus(transaction, key, value);
      }
    }
  });

  return {
    memberId,

    async createDraft(formVersion, step) {
      move(null, 'draft');
      const recordId = random.uuid();
      const at = now();
      const given: Given = { answers: {}, persons: [], atHome: null };
      await write((transaction) =>
        transaction.run(
          `INSERT INTO draft (record_id, base_rev, form_version, step, answers, created_at, updated_at)
           VALUES (?, 0, ?, ?, ?, ?, ?)`,
          recordId,
          formVersion,
          step,
          JSON.stringify(given),
          at,
          at,
        ),
      );
      tell('drafts');
      const times = { createdAt: at, updatedAt: at, consentAt: null };
      return { recordId, formVersion, step, ...given, place: null, ...times };
    },

    putAnswer: (draftId, personId, code, answer) =>
      changeDraft(draftId, (draft) => {
        if (personId === null) return { ...draft, answers: { ...draft.answers, [code]: answer } };
        if (!draft.persons.some(({ id }) => id === personId)) {
          throw new RecordStoreError('not_there');
        }
        const persons = draft.persons.map((person) =>
          person.id === personId
            ? { ...person, answers: { ...person.answers, [code]: answer } }
            : person,
        );
        return { ...draft, persons };
      }),
    putPlace: (draftId, place) => changeDraft(draftId, (draft) => ({ ...draft, place })),
    putProgress: (draftId, progress) =>
      changeDraft(draftId, (draft) => ({ ...draft, ...progress })),

    async addPerson(draftId) {
      const id = random.uuid();
      await changeDraft(draftId, (draft) => ({
        ...draft,
        persons: [...draft.persons, { id, answers: {} }],
      }));
      return id;
    },
    removePerson: (draftId, personId) =>
      changeDraft(draftId, (draft) => ({
        ...draft,
        persons: draft.persons.filter(({ id }) => id !== personId),
      })),

    getDraft: (draftId) => draftIn(database, draftId),
    async listDrafts() {
      const rows = await database.all<DraftRow>(`${DRAFTS} ORDER BY created_at DESC, rowid DESC`);
      return rows.map(asDraft);
    },

    async eraseEmptyDraft(draftId) {
      const isErased = await write(async (transaction) => {
        const draft = await draftIn(transaction, draftId);
        if (draft === null) return true;
        if (Object.keys(draft.answers).length > 0 || draft.persons.length > 0) return false;
        await transaction.run('DELETE FROM draft WHERE record_id = ?', draftId);
        return true;
      });
      if (isErased) tell('drafts');
      return isErased;
    },

    async forgetDeclined(draftId) {
      // Never the change of a household that is saved: that one was counted.
      await write((transaction) =>
        transaction.run('DELETE FROM draft WHERE record_id = ? AND base_rev = 0', draftId),
      );
      tell('drafts');
    },

    async save(draftId, final) {
      const { saved, isNew } = await write(async (transaction) => {
        const draft = await draftIn(transaction, draftId);
        // The second of two taps: the first one closed the draft.
        if (draft === null) return { saved: await savedBefore(transaction, draftId), isNew: false };
        return { saved: await saveIn(transaction, draft, final), isNew: true };
      });
      if (isNew) {
        // Only a count for other members' eyes. It is counted again at the next start.
        await member.noteWaiting().catch(() => undefined);
        tell('drafts');
        tell('records');
        tell('saved');
      }
      return saved;
    },

    async getRecord(recordId) {
      const [row] = await database.all<SavedRecord>(`${RECORDS} WHERE id = ?`, recordId);
      return row ?? null;
    },
    listRecords: () =>
      database.all<SavedRecord>(`${RECORDS} ORDER BY first_saved_at DESC, rowid DESC`),
    countWaiting: () => countWaiting(database),
    async countByState() {
      const rows = await database.all<{ state: SavedRecord['state']; count: number }>(
        'SELECT state, count(*) AS count FROM record GROUP BY state',
      );
      const counts = { saved: 0, received: 0, held: 0, secured: 0, trimmed: 0 };
      for (const { state, count } of rows) counts[state] = count;
      return counts;
    },
    async readRevision(recordId, rev) {
      const [row] = await database.all<Revision>(
        `${REVISIONS} WHERE record_id = ? AND rev = ?`,
        recordId,
        rev,
      );
      return row ?? null;
    },
    verifyAllHashes: () => verifyHashes(database, sha256),
    async lastPlace() {
      const place = await readStatus(database, 'last_place');
      return place === null ? null : (JSON.parse(place) as Place);
    },
    sending: createSending({ member, now, write, tell }),
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
