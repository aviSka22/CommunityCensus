import type { Random } from '@/storage/ports';

import { addDraft, atBeginningOf, draftIn, draftsIn, writeDraft } from './draft-rows';
import { keyDraft } from './household-keys';
import { move } from './moves';
import type { StoreTools } from './tools';
import { RecordStoreError } from './trouble';
import type {
  Answer,
  Draft,
  DraftContent,
  DraftLocation,
  OnlineCheck,
  Place,
  Position,
  YesOrNo,
} from './types';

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
   * What the phone has found so far. Nobody has worked on the form with it, so the form is as old
   * as before. A file that could not be changed yet has no place for it.
   */
  putLocation(draftId: string, location: DraftLocation | null): Promise<void>;
  /** What the server said of the number. It is with this as with the location. */
  putOnlineCheck(draftId: string, check: OnlineCheck): Promise<void>;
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

/** A form does not stand at a question to somebody who is not in the family any more. */
function standing(draft: Draft): Draft {
  const { page, person } = draft.position;
  const isThere = person === null || draft.persons.some(({ id }) => id === person);
  return isThere ? draft : { ...draft, position: atBeginningOf(page) };
}

/** For what the phone writes in it by itself. */
const asBefore = ({ updatedAt }: Draft): string => updatedAt;

export function createDrafts({ member, now, write, tell }: StoreTools, random: Random): Drafts {
  const { database, structure } = member;

  async function changeDraft(
    draftId: string,
    change: (draft: Draft) => Draft,
    changedAt: (draft: Draft) => string = now,
  ): Promise<void> {
    await write(async (transaction) => {
      const draft = await draftIn(transaction, draftId);
      if (draft === null) throw new RecordStoreError('not_there');
      const changed = { ...standing(change(draft)), updatedAt: changedAt(draft) };
      await writeDraft(transaction, structure, changed);
      await keyDraft(transaction, structure, draft, changed);
    });
    tell('drafts');
  }

  return {
    async createDraft(formVersion, step) {
      move(null, 'draft');
      const at = now();
      const draft: Draft = {
        recordId: random.uuid(),
        baseRev: 0,
        formVersion,
        position: atBeginningOf(step),
        step,
        answers: {},
        persons: [],
        atHome: null,
        place: null,
        location: null,
        onlineCheck: null,
        consentAt: null,
        createdAt: at,
        updatedAt: at,
      };
      await write((transaction) => addDraft(transaction, structure, draft));
      tell('drafts');
      return draft;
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
    putLocation: (draftId, location) =>
      changeDraft(draftId, (draft) => ({ ...draft, location }), asBefore),
    putOnlineCheck: (draftId, onlineCheck) =>
      changeDraft(draftId, (draft) => ({ ...draft, onlineCheck }), asBefore),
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
