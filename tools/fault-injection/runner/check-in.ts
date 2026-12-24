/**
 * What a phone does at a check-in, for the tests of a restore, until the app does it: 17-P brings
 * its report and its answer, 17-T the resend instructions, the marker and the trim. It believes no
 * more than the app will: every signature is looked at, and an instruction counts only for the
 * epoch after the phone's own.
 */
import assert from 'node:assert/strict';
import { createPublicKey, randomUUID, verify } from 'node:crypto';

import type { components } from '@/network/generated/api-types';
import { readStatus, writeStatus } from '@/services/record-store/phone-status';
import type { Receipt } from '@/services/record-store/types';
import type { Way } from '@/services/sync/transport';
import type { Transaction } from '@/storage/database';

import { floorsIn, type TestPhone } from './phone';

type Report = components['schemas']['CheckinReport'];
type Answer = components['schemas']['CheckinAnswer'];
type Marker = NonNullable<Answer['secured']>;
type Signature = Readonly<Record<'key_id' | 'signature', string>>;

export interface CheckedIn {
  readonly answer: Answer;
  /** The epochs that the instructions in it have begun on this phone, in their order. */
  readonly began: readonly number[];
  /** So many households of the phone are Saved again, and go once more. */
  readonly again: number;
}

/** What the server signed is the lines of its text, one below the other, and its key at the end. */
function mustBeSigned(
  { trusts }: TestPhone,
  lines: readonly (string | number)[],
  { key_id: keyId, signature }: Signature,
): void {
  const key = trusts.find((one) => one.key_id === keyId);
  assert.ok(key, `${lines[0]} is signed with a key that the phone does not know`);
  const x = Buffer.from(key.public_key, 'base64').toString('base64url');
  const publicKey = createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x }, format: 'jwk' });
  const text = Buffer.from([...lines, keyId].join('\n'));
  assert.ok(verify(null, text, publicKey, Buffer.from(signature, 'base64')), `${lines[0]}`);
}

function mustAllBeSigned(phone: TestPhone, { secured, resend, held }: Answer): void {
  if (secured) {
    const { secured_up_to: upTo, ledger_epoch: epoch, source, published_at: at } = secured;
    mustBeSigned(phone, ['census-secured-v1', upTo, epoch, source, at], secured);
  }
  for (const one of resend) {
    const { ledger_epoch: epoch, floor, issued_at: at } = one;
    mustBeSigned(phone, ['census-resend-v1', epoch, floor, at], one);
  }
  if (held) {
    const records = held.records.map(({ record_id: id, payload_hash: hash }) => `${id} ${hash}`);
    mustBeSigned(phone, ['census-held-v1', held.server_time, ...records], held);
  }
}

const numberIn = async (file: Transaction, key: string, otherwise = 0) =>
  Number((await readStatus(file, key)) ?? otherwise);

const NONE = { saved: 0, received: 0, held: 0, secured: 0, trimmed: 0, stuck: 0 };

async function reportOf(file: Transaction, due: readonly Receipt[]): Promise<Report> {
  const fileId = (await readStatus(file, 'file_id')) ?? randomUUID();
  const counter = (await numberIn(file, 'report_counter')) + 1;
  await writeStatus(file, 'file_id', fileId);
  await writeStatus(file, 'report_counter', String(counter));
  const states = await file.all<{ state: string; count: number }>(
    'SELECT state, count(*) AS count FROM record GROUP BY state',
  );
  const [newest] = await file.all<{ epoch: number; ledger_no: number }>(
    `SELECT ledger_epoch AS epoch, ledger_no FROM receipt
     ORDER BY ledger_epoch DESC, ledger_no DESC LIMIT 1`,
  );
  const counts = Object.fromEntries(states.map(({ state, count }) => [state, count]));
  return {
    ...{ app_version: '0.1.0', app_build: 1, platform: 'android', os_version: '14' },
    ...{ model: 'Synthetic One', schema_version: 1, byte_format: 1, form_version_in_use: 1 },
    ...{ cipher_version: 'none', rooted: null, free_space_mb: null },
    ...{ file_id: fileId, file_no: 1, report_counter: counter, kept_files: [] },
    ...{ declined: [], events: [], held_listed: [], trim_due: [...due] },
    counts: { ...NONE, change_not_sent: 0, ...counts },
    highest_receipt: newest === undefined ? null : { ...newest },
    phone_time: new Date().toISOString(),
    markers: {
      ledger_epoch: await numberIn(file, 'ledger_epoch', 1),
      secured_up_to: await numberIn(file, 'secured_up_to'),
      status: { epoch: 1, ledger_no: 0 },
      forms: 0,
      places_version: null,
    },
  };
}

/** What a restore has lost is Saved again. Its receipt stays, as history. */
async function sendAgain(file: Transaction, epoch: number, floor: number): Promise<number> {
  const lost = await file.all<{ id: string }>(
    `UPDATE record SET state = 'saved', hold_reason = NULL
     WHERE state IN ('received', 'held') AND EXISTS (
       SELECT 1 FROM (
         SELECT ledger_epoch, ledger_no FROM receipt WHERE record_id = record.id
         ORDER BY ledger_epoch DESC, ledger_no DESC LIMIT 1
       ) WHERE ledger_epoch < ? AND ledger_no > ?
     ) RETURNING id`,
    epoch,
    floor,
  );
  const floors = floorsIn(await readStatus(file, 'epoch_floors'));
  await writeStatus(file, 'epoch_floors', JSON.stringify({ ...floors, [epoch]: floor }));
  await writeStatus(file, 'ledger_epoch', String(epoch));
  await writeStatus(file, 'secured_up_to', '0');
  return lost.length;
}

/** What is due and not in the server's signed list, the server does not have. */
async function sendMissing(
  file: Transaction,
  due: readonly Receipt[],
  held: Answer['held'],
): Promise<number> {
  const there = new Set(held?.records.map(({ record_id: id, payload_hash: hash }) => id + hash));
  let again = 0;
  for (const { record_id: id, payload_hash: hash } of held ? due : []) {
    if (there.has(id + hash)) continue;
    const put = await file.all(
      `UPDATE record SET state = 'saved', hold_reason = NULL
       WHERE id = ? AND state IN ('received', 'held') RETURNING id`,
      id,
    );
    again += put.length;
  }
  return again;
}

/** `due`: the receipts of the households whose details the phone would remove. */
export async function checkIn(
  phone: TestPhone,
  { way = 'session', due = [] }: { readonly way?: Way; readonly due?: readonly Receipt[] } = {},
): Promise<CheckedIn> {
  const { memberId, auth, client, member } = phone.app;
  const body = await member.database.write((file) => reportOf(file, due));
  const uploadCredential = (await auth.uploadCredential(memberId)) ?? '';
  const as = way === 'session' ? { member: memberId } : { uploadCredential };
  const answer = await client.send('post', '/v1/sync/checkin', { as, status: 200, body });
  mustAllBeSigned(phone, answer);
  return member.database.write(async (file) => {
    const began: number[] = [];
    let again = 0;
    for (const { ledger_epoch: epoch, floor } of answer.resend) {
      if (epoch !== (await numberIn(file, 'ledger_epoch', 1)) + 1) break;
      again += await sendAgain(file, epoch, floor);
      began.push(epoch);
    }
    if (answer.secured) await takeMarker(file, answer.secured);
    again += await sendMissing(file, due, answer.held);
    return { answer, began, again };
  });
}

/** Only of the phone's own epoch, and never a lower one than it has. */
async function takeMarker(file: Transaction, { ledger_epoch: epoch, secured_up_to: upTo }: Marker) {
  if (epoch !== (await numberIn(file, 'ledger_epoch', 1))) return;
  const known = await numberIn(file, 'secured_up_to');
  await writeStatus(file, 'secured_up_to', String(Math.max(known, upTo)));
}

/** So many of the phone's households a marker covers that it believes: in a copy that was proved. */
export async function covered(phone: TestPhone): Promise<number> {
  const { database } = phone.app.member;
  const upTo = Number((await readStatus(database, 'secured_up_to')) ?? 0);
  const records = await phone.records();
  return records.filter(({ receipt }) => receipt !== null && receipt.ledger_no <= upTo).length;
}
