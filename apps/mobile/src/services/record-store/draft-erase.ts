import type { Transaction } from '@/storage/database';
import type { Sha256 } from '@/storage/ports';

import { contentOf } from './content';
import { countDeclined, tallyIn } from './declined-tally';
import { draftIn, draftsIn, eraseEveryWord, WITH_POSITION } from './draft-rows';
import { eraseKey } from './household-keys';
import type { StoreTools } from './tools';
import { RecordStoreError } from './trouble';
import type { Declined, Draft, Revision } from './types';
import { isUnchanged } from './unchanged';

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
  /**
   * Only a change that says what its household says already, for whoever has only looked: it would
   * hold the household back for nothing. Says whether it is gone.
   */
  eraseEmptyChange(recordId: string): Promise<boolean>;
}

/**
 * A form in which nothing at all was given is no household: the app was ended on its first page.
 * No list shows it.
 */
export const isUntouched = ({
  baseRev,
  answers,
  persons,
  atHome,
  place,
  consentAt,
}: Draft): boolean =>
  baseRev === 0 &&
  Object.keys(answers).length === 0 &&
  persons.length === 0 &&
  atHome === null &&
  place === null &&
  consentAt === null;

/**
 * The app can be ended while a member only looks into a saved household. Nobody has left that
 * change, and nothing would send its household until somebody finds it among the drafts. So it goes
 * at the next start, before any form stands on it. One that cannot go stays, as it was.
 */
export async function takeBackEmptyChanges(
  { member }: Pick<StoreTools, 'member'>,
  { eraseEmptyChange }: Pick<Erasing, 'eraseEmptyChange'>,
): Promise<void> {
  const drafts = await draftsIn(member.database).catch((): readonly Draft[] => []);
  for (const { recordId, baseRev } of drafts) {
    if (baseRev > 0) await eraseEmptyChange(recordId).catch(() => undefined);
  }
}

export function createErasing({ member, now, write, tell }: StoreTools, sha256: Sha256): Erasing {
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

  /** What the family said, and its name and number among those that others are compared with. */
  async function eraseIn(transaction: Transaction, draftId: string): Promise<void> {
    await eraseEveryWord(transaction, draftId);
    await eraseKey(transaction, member.structure, draftId);
  }

  /** The change and what its household says, or null where there is no such change. */
  async function changeIn(transaction: Transaction, recordId: string) {
    const draft = await draftIn(transaction, recordId);
    if (draft === null || draft.baseRev === 0) return null;
    const [saved] = await transaction.all<Pick<Revision, 'bytes' | 'hash'>>(
      'SELECT bytes, hash FROM revision WHERE record_id = ? AND rev = ?',
      recordId,
      draft.baseRev,
    );
    return saved === undefined ? null : { draft, saved: await contentOf(sha256, saved) };
  }

  /** `work` says whether it removed a draft. Then no word of it is left in any file either. */
  async function erasing(work: (transaction: Transaction) => Promise<boolean>): Promise<void> {
    if (!(await write(work))) return;
    // Before anybody is told: whoever fails then must not keep the words in the log.
    await member.database.emptyLog();
    tell('drafts');
  }

  return {
    decline: (draftId, villageId) =>
      erasing(async (transaction) => {
        if ((await unsavedIn(transaction, draftId)) === null) return false;
        if (canCount) await countDeclined(transaction, villageId, now());
        await eraseIn(transaction, draftId);
        return true;
      }),
    declinedTally: async () => (canCount ? tallyIn(member.database) : []),
    discardDraft: (draftId) =>
      erasing(async (transaction) => {
        if ((await unsavedIn(transaction, draftId)) === null) return false;
        await eraseIn(transaction, draftId);
        return true;
      }),
    async discardChangeDraft(recordId) {
      await erasing(async (transaction) => {
        const draft = await draftIn(transaction, recordId);
        if (draft === null) return false;
        const records = await transaction.all('SELECT id FROM record WHERE id = ?', recordId);
        if (records.length === 0 || draft.baseRev === 0) throw new RecordStoreError('not_saved');
        // What it is compared by stays: that is what its record says.
        await eraseEveryWord(transaction, recordId);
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
        await eraseIn(transaction, draftId);
        return true;
      });
      return isGone;
    },
    async eraseEmptyChange(recordId) {
      let isGone = false;
      await erasing(async (transaction) => {
        const change = await changeIn(transaction, recordId);
        if (change === null || !isUnchanged(change.draft, change.saved)) return false;
        await eraseEveryWord(transaction, recordId);
        isGone = true;
        return true;
      });
      // As above: its household waits to be sent again.
      if (isGone) tell('saved');
      return isGone;
    },
  };
}
