/** What stands on the storage of a phone, read beside the app: it is not asked. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

import { isInLedger, type KnownLedger } from '@/services/record-store/known-ledger';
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

/** The last entry that counts of each epoch that a restore has begun, as this file has it. */
export const floorsIn = (status: Row): Readonly<Record<string, number>> =>
  JSON.parse((status['epoch_floors'] as string | undefined) || '{}') as Record<string, number>;

/** What the server has signed of its ledger, and of the restores since, as this file has it. */
const ledgerOf = ({ status }: Rows): KnownLedger => ({
  ledgerEpoch: Number(status['ledger_epoch'] ?? 1),
  floors: floorsIn(status),
});

/** A receipt as its row has it. */
type Stored = Receipt & { readonly answer: string; readonly stored_at: string };

/**
 * The newest one of a household that the phone still believes, or else the newest of all. What the
 * server had lost meanwhile has older ones too.
 */
function newestOf(file: Rows, id: unknown): Stored | undefined {
  const all = (about(file.receipts, id) as unknown as readonly Stored[]).toSorted(
    (one, two) => one.ledger_epoch - two.ledger_epoch || one.ledger_no - two.ledger_no,
  );
  const ledger = ledgerOf(file);
  return all.findLast((one) => isInLedger(one, ledger)) ?? all.at(-1);
}

/** What goes once more keeps the receipt that it had, and that says nothing any more. */
function receiptOf(file: Rows, id: unknown): Receipt | null {
  const newest = newestOf(file, id);
  if (newest === undefined) return null;
  const { answer: _answer, stored_at: _storedAt, ...receipt } = newest;
  return receipt;
}

export const householdsIn = (file: Rows): readonly OnPhone[] =>
  file.records.map((record) => {
    const id = record['id'] as string;
    const state = record['state'] as string;
    return {
      id,
      state,
      hold_reason: record['hold_reason'] as string | null,
      revisions: Object.fromEntries(
        about(file.revisions, id).map(({ rev, hash }) => [String(rev), hash as string]),
      ),
      receipt: state === 'saved' ? null : receiptOf(file, id),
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
  const ledger = ledgerOf(file);
  for (const record of file.records) {
    const { id, state, latest_rev: latest, stuck, change_not_sent: isLeft } = record;
    const receipt = newestOf(file, id);
    // Lost by a restore, or named as lost where this household was due: then it goes again, unless
    // only its summary is left.
    const isLost =
      state !== 'trimmed' &&
      receipt !== undefined &&
      (!isInLedger(receipt, ledger) || (record['resend_rev'] ?? null) !== null);
    const [tried] = about(file.attempts, id);
    const isWaiting = state === 'saved';
    const hasFailed = Number(tried?.['consecutive_failures'] ?? 0) >= STUCK_AFTER;
    const said = {
      isWaiting: receipt === undefined || isLost,
      isStuck: stuck === 1,
      isLeft: isLeft === 1,
    };
    const is = {
      isWaiting,
      isStuck: isWaiting && hasFailed,
      isLeft: receipt !== undefined && Number(latest) > receipt.rev,
    };
    assert.deepEqual(said, is, `${String(id)} is ${String(state)}`);
  }
}
