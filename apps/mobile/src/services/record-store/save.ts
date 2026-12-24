import { familyKeyOf } from '@/services/duplicates/household-key';
import type { Transaction } from '@/storage/database';
import type { Sha256 } from '@/storage/ports';

import { draftIn, eraseDraft } from './draft-rows';
import { hashOf } from './hash';
import { keyRecord } from './household-keys';
import { move } from './moves';
import { readStatus, writeStatus } from './phone-status';
import { nextCount, referenceOf } from './reference';
import { BYTE_FORMAT, recordBytes } from './serialise';
import type { StoreTools } from './tools';
import { RecordStoreError } from './trouble';
import type { Draft, FinalAnswers, Saved } from './types';

export interface Saving {
  /** Once this returns the household is on the storage for good, and its draft is closed. */
  save(draftId: string, final: FinalAnswers): Promise<Saved>;
}

/** What stands in every record, beside what the family said. */
export interface SavingParts {
  readonly memberId: string;
  /** As the server named this phone at the sign-in. */
  readonly device: { readonly id: string; readonly code: string };
  readonly app: { readonly build: number; readonly version: string };
  readonly sha256: Sha256;
}

export function createSaving(tools: StoreTools, parts: SavingParts): Saving {
  const { member, now, write, tell } = tools;
  const { memberId, device, app, sha256 } = parts;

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
    // The last look, whatever a screen forgot: the family said yes, to a notice that has a number.
    const hasAgreed = final.answers['consent_count'] === 'yes';
    if (!hasAgreed || !(final.consent.notice_version >= 1)) {
      throw new RecordStoreError('consent_missing');
    }
    const { recordId, formVersion, place, persons } = draft;
    // Somebody whom only the caller knows of would be left out, and nobody would ever see it.
    const isOfDraft = Object.keys(final.persons).length === persons.length;
    if (place === null || !isOfDraft) throw new RecordStoreError('not_recordable');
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
      location: final.location,
      flags: final.flags,
      at_home: final.atHome,
    });
    const hash = await hashOf(sha256, bytes);
    const { sub_community: subCommunity } = final.answers;
    const key = familyKeyOf({ answers: final.answers, persons: [] });

    await transaction.run(
      `INSERT INTO record (id, reference, state, latest_rev, form_version, head_name, village_id,
         first_saved_at, last_saved_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      recordId,
      reference,
      state,
      rev,
      formVersion,
      key.headName,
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
    const household = { recordId, villageId: place.village_id, savedAt };
    await keyRecord(transaction, member.structure, household, key);
    await eraseDraft(transaction, recordId);
    await writeStatus(transaction, 'ref_counter', String(count));
    await writeStatus(transaction, 'last_place', JSON.stringify(place));
    if (typeof subCommunity === 'string') {
      await writeStatus(transaction, 'last_sub_community', subCommunity);
    }
    return { recordId, rev, bytes, hash, formVersion, savedAt, reference };
  }

  return {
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
  };
}
