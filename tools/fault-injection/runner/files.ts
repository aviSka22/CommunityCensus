/** What stands on the storage of a phone, read beside the app: it is not asked. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

import type { Draft, Receipt } from '@/services/record-store/types';
import { nodeFiles, nodeStorage } from '@/storage/node';
import type { PhoneFolder } from '@/storage/node/phone';
import { isUnreadable } from '@/storage/ports';

import type { OnPhone } from './register';

export type Row = Readonly<Record<string, unknown>>;
/** Everything that sending may touch, as it stands in one file. */
export interface Rows {
  readonly name: string;
  readonly records: readonly Row[];
  readonly revisions: readonly Row[];
  readonly receipts: readonly Row[];
  readonly attempts: readonly Row[];
  readonly drafts: readonly Row[];
  readonly status: Row;
}

/** Null where the file does not open with this key. The app may be at work in it meanwhile. */
async function rowsOf(folder: string, name: string, key: string): Promise<Rows | null> {
  const file = await nodeStorage(folder).open(name);
  const all = (table: string) => file.all<Row>(`SELECT * FROM ${table}`);
  try {
    await file.run(`PRAGMA key = "x'${key}'"`);
    const status = await all('phone_status');
    return {
      name,
      records: await all('record'),
      revisions: await all('revision'),
      receipts: await all('receipt'),
      attempts: await all('sync_attempt'),
      drafts: await all('draft'),
      status: Object.fromEntries(status.map(({ key: what, value }) => [String(what), value])),
    };
  } catch (error) {
    if (isUnreadable(error)) return null;
    throw error;
  } finally {
    await file.close();
  }
}

/** The files of a member that open with a key of this phone. The one they are at work in is first. */
export async function filesOf(phone: PhoneFolder, memberId: string): Promise<readonly Rows[]> {
  const names = nodeFiles(phone.folder)
    .names()
    .filter((name) => name.startsWith(`member-${memberId}.`) && name.endsWith('.db'));
  const keys = [...phone.keys].filter(([name]) => name.startsWith(`dbkey.${memberId}`));
  const found: Rows[] = [];
  for (const name of names.sort()) {
    for (const [, key] of keys) {
      const rows = await rowsOf(phone.folder, name, key);
      if (rows !== null) found.push(rows);
    }
  }
  return found;
}

const about = (rows: readonly Row[], id: unknown) => rows.filter((one) => one['record_id'] === id);

export const householdsIn = ({ records, revisions, receipts }: Rows): readonly OnPhone[] =>
  records.map((record) => {
    const id = record['id'] as string;
    const [row] = about(receipts, id);
    const { answer: _answer, stored_at: _storedAt, ...receipt } = row ?? {};
    return {
      id,
      state: record['state'] as string,
      hold_reason: record['hold_reason'] as string | null,
      revisions: Object.fromEntries(
        about(revisions, id).map(({ rev, hash }) => [String(rev), hash as string]),
      ),
      receipt: row === undefined ? null : (receipt as unknown as Receipt),
    };
  });

/** What somebody has given in a form. */
export type Given = Pick<
  Draft,
  'recordId' | 'baseRev' | 'answers' | 'persons' | 'atHome' | 'place' | 'consentAt'
>;
export const givenIn = (draft: Given): Given => {
  const { recordId, baseRev, answers, persons, atHome, place, consentAt } = draft;
  return { recordId, baseRev, answers, persons, atHome, place, consentAt };
};

/** Every form that is open in this file: of a new family, or of a household that is changed. */
export const formsIn = ({ drafts }: Rows): readonly Given[] =>
  drafts.map((row) =>
    givenIn({
      ...(JSON.parse(row['answers'] as string) as Pick<Draft, 'answers' | 'persons' | 'atHome'>),
      recordId: row['record_id'] as string,
      baseRev: row['base_rev'] as number,
      place: JSON.parse((row['place'] as string | null) ?? 'null') as Draft['place'],
      consentAt: row['consent_at'] as string | null,
    }),
  );

/** A household that fails so often in a row is tried once an hour, and shown (S16). */
const STUCK_AFTER = 5;

/** The bytes are those that were hashed, and what a household is said to be follows from its rows. */
export function mustAgree(file: Rows): void {
  for (const { record_id: id, rev, bytes, hash } of file.revisions) {
    const now = createHash('sha256').update(bytes as Uint8Array);
    assert.equal(now.digest('hex'), hash, `${String(id)}, revision ${String(rev)}`);
  }
  for (const { id, state, latest_rev: latest, stuck, change_not_sent: isLeft } of file.records) {
    const [receipt] = about(file.receipts, id);
    const [tried] = about(file.attempts, id);
    const isWaiting = state === 'saved';
    const hasFailed = Number(tried?.['consecutive_failures'] ?? 0) >= STUCK_AFTER;
    const said = { isWaiting: receipt === undefined, isStuck: stuck === 1, isLeft: isLeft === 1 };
    const is = {
      isWaiting,
      isStuck: isWaiting && hasFailed,
      isLeft: receipt !== undefined && Number(latest) > Number(receipt['rev']),
    };
    assert.deepEqual(said, is, `${String(id)} is ${String(state)}`);
  }
}
