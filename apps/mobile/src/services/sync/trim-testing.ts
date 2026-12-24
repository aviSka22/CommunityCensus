import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { ed25519 } from '@noble/curves/ed25519.js';

import { saveAny } from '@/services/record-store/testing';
import type { Receipt, ResendInstruction, SecuredMarker } from '@/services/record-store/types';
import type { OpenMember } from '@/storage/member-files';
import type { PhoneFolder } from '@/storage/node/phone';

import type { CheckinAnswer } from './answer-part';
import { applyAnswer } from './checkin-answer';
import { heldText, instructionText, markerText } from './checkin-check';
import { answerWith, openToCheckIn } from './checkin-testing';
import type { FakeServer } from './testing';
import { dueToTrim, trimDue } from './trim';

/** For the tests of what the server signs beside a receipt, and of what goes from the phone by it. */
type Signer = FakeServer['current'];

function signed<Part extends { readonly key_id: string; readonly signature: string }>(
  { id, secret }: Signer,
  said: Omit<Part, 'key_id' | 'signature'>,
  textOf: (part: Part) => string,
): Part {
  const part = { ...said, key_id: id, signature: '' } as unknown as Part;
  const signature = ed25519.sign(new TextEncoder().encode(textOf(part)), secret);
  return { ...part, signature: Buffer.from(signature).toString('base64') };
}

export const markerFor = (signer: Signer, upTo: number, more: Partial<SecuredMarker> = {}) =>
  signed<SecuredMarker>(
    signer,
    {
      ...{ ledger_epoch: 1, secured_up_to: upTo, source: 'offsite' },
      ...{ published_at: '2027-03-08T02:00:00.000000Z', ...more },
    },
    markerText,
  );

export const instructionFor = (signer: Signer, ledger_epoch: number, floor: number) =>
  signed<ResendInstruction>(
    signer,
    { ledger_epoch, floor, issued_at: '2027-03-09T02:00:00.000000Z' },
    instructionText,
  );

/**
 * The server comes back from a copy that holds its ledger up to here. What it took in after that it
 * has not any more, and its instruction says so.
 */
export function restored(server: FakeServer, upTo: number): ResendInstruction {
  for (const [recordId, { receipt }] of server.stored) {
    if (receipt.ledger_no > upTo) server.stored.delete(recordId);
  }
  server.epoch += 1;
  return instructionFor(server.current, server.epoch, upTo);
}

type Named = Pick<Receipt, 'record_id' | 'payload_hash'>;
export const heldFor = (signer: Signer, server_time: string, records: readonly Named[]) =>
  signed<NonNullable<CheckinAnswer['held']>>(
    signer,
    {
      server_time,
      records: records.map(({ record_id, payload_hash }) => ({ record_id, payload_hash })),
    },
    heldText,
  );

export const MINUTE = 60 * 1000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;
/** The clock of the server so long after its first answer, in the one form that it writes. */
export const serverTime = (after: number): string =>
  new Date(Date.parse(answerWith().server_time) + after).toISOString().replace('Z', '000Z');

/** The bytes of every revision, as they stand on the phone. */
export const bytesOn = ({ database }: OpenMember) =>
  database.all<{ record_id: string; rev: number; bytes: string; hash: string }>(
    'SELECT record_id, rev, hex(bytes) AS bytes, hash FROM revision ORDER BY record_id, rev',
  );
export async function statesOn({ database }: OpenMember): Promise<Record<string, string>> {
  const rows = await database.all<{ id: string; state: string }>(
    'SELECT id, state FROM record ORDER BY rowid',
  );
  return Object.fromEntries(rows.map(({ id, state }) => [id, state]));
}

/** Which of these stand anywhere in the bytes of the phone's files: databases, logs and all else. */
export function foundIn(phone: PhoneFolder, words: readonly string[]): string[] {
  const files = readdirSync(phone.folder).map((name) => readFileSync(join(phone.folder, name)));
  return words.filter((word) => files.some((bytes) => bytes.includes(Buffer.from(word, 'utf8'))));
}

type Opened = Awaited<ReturnType<typeof openToCheckIn>>;
export interface Exchange {
  /** What becomes of the answer on its way. */
  readonly spoil?: (answer: CheckinAnswer, asked: readonly Receipt[]) => CheckinAnswer;
  /** What the member does while the request is on its way. */
  readonly meanwhile?: () => Promise<unknown>;
}

/**
 * One check-in for one file, as `checkin.ts` makes it: it asks for what is due, the server signs
 * which of these it holds, and what may go goes. Says what was asked, and what it changed.
 */
export async function checkIn(
  { file, member, server }: Pick<Opened, 'file' | 'member' | 'server'>,
  after: number,
  { spoil = (answer) => answer, meanwhile }: Exchange = {},
) {
  const asked = await dueToTrim(member.database, member.structure, 500);
  await meanwhile?.();
  const holds = asked.filter(
    ({ record_id: recordId, payload_hash: hash }) =>
      server.stored.get(recordId)?.receipt.payload_hash === hash,
  );
  const server_time = serverTime(after);
  const held = heldFor(server.current, server_time, holds);
  const answer = spoil(answerWith({ server_time, ...(asked.length > 0 && { held }) }), asked);
  const seen = new Set<string>();
  const applying = {
    ...{ answer, keys: server.keys },
    changed: (what: string) => void seen.add(what),
  };
  await applyAnswer(file, applying);
  await trimDue(file, { ...applying, asked });
  return { asked: asked.map(({ record_id: recordId }) => recordId), changed: [...seen].sort() };
}

/** Ledger entries of the played server begin at 1001, and no test sends so many. */
export const ALL = 5000;

/**
 * Households that are sent, and stand in a verified copy since the first answer of the server. All
 * that they wait for is seven days of its clock.
 */
export async function openSecured({ count = 2, phone }: { count?: number; phone?: PhoneFolder }) {
  const opened = await openToCheckIn(phone);
  const { store, server } = opened;
  const ids: string[] = [];
  while (ids.length < count) ids.push((await saveAny(store)).recordId);
  await opened.send();
  await opened.hear({ secured: markerFor(server.current, ALL) }, server.keys);
  return {
    ...opened,
    ids,
    /** The server is heard, so that what is due by its clock is asked about the next time. */
    checkIn: (after: number, exchange?: Exchange) => checkIn(opened, after, exchange),
  };
}
