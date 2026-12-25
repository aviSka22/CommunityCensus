import { savedLocation } from '@/services/location/service';
import type { Transaction } from '@/storage/database';
import type { Sha256 } from '@/storage/ports';

import { addDraft, atBeginningOf, draftIn } from './draft-rows';
import { hashOf } from './hash';
import type { InFlight } from './in-flight';
import type { StoreTools } from './tools';
import { RecordStoreError } from './trouble';
import type { Draft, RecordContent } from './types';

/** The page on which a saved household opens again: it shows every answer, and each can be changed. */
const OPENS_AT = 'review';

export interface Changing {
  /**
   * Opens a saved household as a form again, with the answers of its newest revision. Save then
   * writes the next revision beside the earlier ones (`save.ts`), and until that, or until
   * `discardChangeDraft`, the household is not sent. A household can be changed until the server has
   * it (master plan Part 8), so it is refused
   * - with `not_saved` where a receipt has come,
   * - with `sending` while it is in a request: after `whenSettled` it can be asked for again,
   * - with `already_open` where its change is open: that draft has the ID of the household.
   */
  openChangeDraft(recordId: string): Promise<Draft>;
}

interface NewestRevision {
  readonly state: string;
  readonly rev: number;
  readonly bytes: Uint8Array;
  readonly hash: string;
}

export function createChanging(
  { member, now, write, tell }: StoreTools,
  inFlight: InFlight,
  sha256: Sha256,
): Changing {
  /** The one time that the bytes of a household are read for its answers. They never change. */
  async function contentOf({ bytes, hash }: NewestRevision): Promise<RecordContent> {
    // A change of what the storage has spoilt would be sent as if the family had said it.
    if ((await hashOf(sha256, bytes)) !== hash) throw new RecordStoreError('storage_failed');
    return JSON.parse(new TextDecoder().decode(bytes)) as RecordContent;
  }

  /** The sender takes its households in the same turns, so that no change opens on its way. */
  async function openIn(transaction: Transaction, recordId: string): Promise<Draft> {
    // Of one that was trimmed no revision is left, and it is not saved: the server has it.
    const [newest] = await transaction.all<NewestRevision>(
      `SELECT record.state, revision.rev, revision.bytes, revision.hash
       FROM record LEFT JOIN revision
         ON revision.record_id = record.id AND revision.rev = record.latest_rev
       WHERE record.id = ?`,
      recordId,
    );
    if (newest === undefined) throw new RecordStoreError('not_there');
    if (inFlight.has(recordId)) throw new RecordStoreError('sending');
    if (newest.state !== 'saved') throw new RecordStoreError('not_saved');
    if ((await draftIn(transaction, recordId)) !== null) {
      throw new RecordStoreError('already_open');
    }
    const said = await contentOf(newest);
    const at = now();
    const draft: Draft = {
      recordId,
      baseRev: newest.rev,
      formVersion: said.form_version,
      position: atBeginningOf(OPENS_AT),
      step: OPENS_AT,
      answers: said.answers,
      persons: said.persons,
      atHome: said.at_home,
      place: said.place,
      location: savedLocation(said),
      onlineCheck: null,
      consentAt: said.consent.at,
      createdAt: at,
      updatedAt: at,
    };
    await addDraft(transaction, member.structure, draft);
    return draft;
  }

  return {
    async openChangeDraft(recordId) {
      const draft = await write((transaction) => openIn(transaction, recordId));
      tell('drafts');
      return draft;
    },
  };
}
