import type { Transaction } from '@/storage/database';

import { countDeclined, tallyIn } from './declined-tally';
import { draftIn, eraseDraft, WITH_POSITION } from './draft-rows';
import type { StoreTools } from './tools';
import { RecordStoreError } from './trouble';
import type { Declined, Draft } from './types';

/**
 * Every way out of a draft but Save. A person asks for each, unless nothing was ever given in it:
 * no timer, no clean-up and no sign-out touches one.
 */
export interface Erasing {
  /**
   * The family does not agree to be counted, and the member has confirmed the village: one more is
   * counted there, and nothing about the family stays. Both, or neither. Doing it again counts
   * nobody twice. Refused with `has_saved_revision` for a household that was saved.
   */
  decline(draftId: string, villageId: string): Promise<void>;
  /** By village, for the check-in. No screen shows it. */
  declinedTally(): Promise<readonly Declined[]>;
  /**
   * The member gives up their own unfinished form, after a dialog that names the family. Refused
   * with `has_saved_revision` for a household that was saved: that is never discarded.
   */
  discardDraft(draftId: string): Promise<void>;
  /**
   * The member gives up a change of a household that is saved: the draft goes, and the household
   * stays as it was, with every revision. Refused with `not_saved` for one that was never saved.
   */
  discardChangeDraft(recordId: string): Promise<void>;
  /** Only a draft in which nothing was ever given. Says whether it is gone. */
  eraseEmptyDraft(draftId: string): Promise<boolean>;
  /** A decline that is not counted, until the form asks for the village. */
  forgetDeclined(draftId: string): Promise<void>;
}

const isUntouched = ({ baseRev, answers, persons, atHome, place, consentAt }: Draft): boolean =>
  baseRev === 0 &&
  Object.keys(answers).length === 0 &&
  persons.length === 0 &&
  atHome === null &&
  place === null &&
  consentAt === null;

export function createErasing({ member, now, write, tell }: StoreTools): Erasing {
  /** A file that could not be changed yet holds no count. The family's wish does not wait for it. */
  const canCount = member.structure >= WITH_POSITION;

  /** The draft of a household that was never saved, or null where there is none any more. */
  async function unsavedIn(transaction: Transaction, draftId: string): Promise<Draft | null> {
    const draft = await draftIn(transaction, draftId);
    const records = await transaction.all('SELECT id FROM record WHERE id = ?', draftId);
    if (records.length > 0 || (draft !== null && draft.baseRev > 0)) {
      throw new RecordStoreError('has_saved_revision');
    }
    return draft;
  }

  /** `work` says whether it removed a draft. Then no word of it is left in any file either. */
  async function erasing(work: (transaction: Transaction) => Promise<boolean>): Promise<void> {
    if (!(await write(work))) return;
    tell('drafts');
    await member.database.emptyLog();
  }

  return {
    decline: (draftId, villageId) =>
      erasing(async (transaction) => {
        if ((await unsavedIn(transaction, draftId)) === null) return false;
        if (canCount) await countDeclined(transaction, villageId, now());
        await eraseDraft(transaction, draftId);
        return true;
      }),
    declinedTally: async () => (canCount ? tallyIn(member.database) : []),
    discardDraft: (draftId) =>
      erasing(async (transaction) => {
        if ((await unsavedIn(transaction, draftId)) === null) return false;
        await eraseDraft(transaction, draftId);
        return true;
      }),
    async discardChangeDraft(recordId) {
      await erasing(async (transaction) => {
        const draft = await draftIn(transaction, recordId);
        if (draft === null) return false;
        const records = await transaction.all('SELECT id FROM record WHERE id = ?', recordId);
        if (records.length === 0 || draft.baseRev === 0) throw new RecordStoreError('not_saved');
        await eraseDraft(transaction, recordId);
        return true;
      });
      // The change held its household back, and nothing else would start its sending.
      tell('saved');
    },
    async eraseEmptyDraft(draftId) {
      let isGone = true;
      await erasing(async (transaction) => {
        const draft = await draftIn(transaction, draftId);
        isGone = draft === null || isUntouched(draft);
        if (draft === null || !isGone) return false;
        await eraseDraft(transaction, draftId);
        return true;
      });
      return isGone;
    },
    forgetDeclined: (draftId) =>
      erasing(async (transaction) => {
        // Never the change of a household that is saved: that one was counted.
        const draft = await draftIn(transaction, draftId);
        if (draft === null || draft.baseRev > 0) return false;
        await eraseDraft(transaction, draftId);
        return true;
      }),
  };
}
