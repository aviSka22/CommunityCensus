import type { Random } from '@/storage/ports';

import { atBeginningOf, draftIn, draftsIn, type Given } from './draft-rows';
import { move } from './moves';
import type { StoreTools } from './tools';
import { RecordStoreError } from './trouble';
import type { Answer, Draft, DraftContent, Place, Position, YesOrNo } from './types';

/** The unfinished forms. Save closes one (`save.ts`), and `draft-erase.ts` has the other ways out. */
export interface Drafts {
  createDraft(formVersion: number, step: string): Promise<Draft>;
  /** Of the household, or of one person in the draft. The form then stands at that question. */
  putAnswer(draftId: string, personId: string | null, code: string, answer: Answer): Promise<void>;
  /**
   * What one act of the form does to the answers and the people, and where the form stands after
   * it, all of it or nothing. `update` is given what stands on the storage, so it says what it
   * sets, and not what it found before. Without `at` the form stays where it stood.
   */
  updateDraft(
    draftId: string,
    update: (content: DraftContent) => DraftContent,
    at?: Position,
  ): Promise<void>;
  /** Null takes it away: another one is only half chosen. */
  putPlace(draftId: string, place: Place | null): Promise<void>;
  /**
   * The page that the form goes to, at its beginning, and the two things that it notes and that are
   * no answers to its questions.
   */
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
}

export function createDrafts({ member, now, write, tell }: StoreTools, random: Random): Drafts {
  const { database } = member;

  async function changeDraft(draftId: string, change: (draft: Draft) => Draft): Promise<void> {
    await write(async (transaction) => {
      const draft = await draftIn(transaction, draftId);
      if (draft === null) throw new RecordStoreError('not_there');
      const { position, answers, persons, presets, atHome, place, consentAt } = change(draft);
      const given: Given = { answers, persons, presets, atHome };
      await transaction.run(
        `UPDATE draft SET step = ?, answers = ?, place = ?, consent_at = ?, updated_at = ?
         WHERE record_id = ?`,
        position.page,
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
      return {
        recordId,
        baseRev: 0,
        formVersion,
        position: atBeginningOf(step),
        step,
        ...given,
        place: null,
        consentAt: null,
        createdAt: at,
        updatedAt: at,
      };
    },

    putAnswer: (draftId, personId, code, answer) =>
      changeDraft(draftId, (before) => {
        const position = { page: before.step, person: personId, code };
        const draft = { ...before, position };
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
    updateDraft: (draftId, update, at) =>
      changeDraft(draftId, (draft) => ({
        ...draft,
        ...update(draft),
        position: at ?? draft.position,
      })),
    putPlace: (draftId, place) => changeDraft(draftId, (draft) => ({ ...draft, place })),
    putProgress: (draftId, { step, ...noted }) =>
      changeDraft(draftId, (draft) => ({
        ...draft,
        ...noted,
        position: step === undefined ? draft.position : atBeginningOf(step),
      })),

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
    listDrafts: () => draftsIn(database),
  };
}
