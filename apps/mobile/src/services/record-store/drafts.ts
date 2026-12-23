import type { Transaction } from '@/storage/database';
import type { Random } from '@/storage/ports';

import { move } from './moves';
import type { StoreTools } from './tools';
import { RecordStoreError } from './trouble';
import type { Answer, Draft, DraftContent, Place, YesOrNo } from './types';

/** The unfinished forms. Save closes one (`save.ts`). */
export interface Drafts {
  createDraft(formVersion: number, step: string): Promise<Draft>;
  /** Of the household, or of one person in the draft. */
  putAnswer(draftId: string, personId: string | null, code: string, answer: Answer): Promise<void>;
  /**
   * What one act of the form does to the answers and the people, all of it or nothing. `update` is
   * given what stands on the storage, so it says what it sets, and not what it found before.
   */
  updateDraft(draftId: string, update: (content: DraftContent) => DraftContent): Promise<void>;
  /** Null takes it away: another one is only half chosen. */
  putPlace(draftId: string, place: Place | null): Promise<void>;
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
}

/** The answers column of a draft. */
interface Given extends DraftContent {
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

const asDraft = ({ baseRev: _baseRev, answers, place, ...row }: DraftRow): Draft => ({
  ...row,
  ...(JSON.parse(answers) as Given),
  place: place === null ? null : (JSON.parse(place) as Place),
});

export async function draftIn(
  from: Pick<Transaction, 'all'>,
  draftId: string,
): Promise<Draft | null> {
  const [row] = await from.all<DraftRow>(`${DRAFTS} WHERE record_id = ?`, draftId);
  return row === undefined ? null : asDraft(row);
}

export function createDrafts({ member, now, write, tell }: StoreTools, random: Random): Drafts {
  const { database } = member;

  async function changeDraft(draftId: string, change: (draft: Draft) => Draft): Promise<void> {
    await write(async (transaction) => {
      const draft = await draftIn(transaction, draftId);
      if (draft === null) throw new RecordStoreError('not_there');
      const { step, answers, persons, presets, atHome, place, consentAt } = change(draft);
      const given: Given = { answers, persons, presets, atHome };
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

  return {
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
    updateDraft: (draftId, update) =>
      changeDraft(draftId, (draft) => ({ ...draft, ...update(draft) })),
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
  };
}
