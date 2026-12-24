import type {
  HeldList,
  ResendInstruction,
  SecuredMarker,
  VerifiedHeld,
  VerifiedMarker,
  VerifiedResend,
} from '@/services/record-store/types';

import type { TrustedKeys } from './keys';
import { failedSignature, hasFields } from './signature';

/** Why a signed part of an answer is not believed: the first check that failed. */
export type FailedPart =
  /** It is not one at all. */
  | 'unreadable'
  | 'key_id'
  | 'signature'
  | 'ledger_epoch'
  | 'secured_up_to'
  | 'source'
  | 'server_time';

interface Trusting {
  readonly keys: TrustedKeys;
}

/** What the server signs of each part, version 1 (data/reference/receipt/README.md): for good. */
export const markerText = (marker: SecuredMarker): string => {
  const { secured_up_to, ledger_epoch, source, published_at, key_id } = marker;
  return ['census-secured-v1', secured_up_to, ledger_epoch, source, published_at, key_id].join(
    '\n',
  );
};
export const instructionText = (instruction: ResendInstruction): string => {
  const { ledger_epoch, floor, issued_at, key_id } = instruction;
  return ['census-resend-v1', ledger_epoch, floor, issued_at, key_id].join('\n');
};
export const heldText = ({ server_time, records, key_id }: HeldList): string => {
  const lines = records.map(({ record_id, payload_hash }) => `${record_id} ${payload_hash}`);
  return ['census-held-v1', server_time, ...lines, key_id].join('\n');
};

const MARKER = {
  texts: ['source', 'published_at', 'key_id', 'signature'],
  numbers: ['ledger_epoch', 'secured_up_to'],
};
const INSTRUCTION = {
  texts: ['issued_at', 'key_id', 'signature'],
  numbers: ['ledger_epoch', 'floor'],
};
const HELD = { texts: ['server_time', 'key_id', 'signature'], numbers: [] };
const HELD_RECORD = { texts: ['record_id', 'payload_hash'], numbers: [] };

const isMarker = (said: unknown): said is SecuredMarker => hasFields(said, MARKER);
const isInstruction = (said: unknown): said is ResendInstruction => hasFields(said, INSTRUCTION);
function isHeldList(said: unknown): said is HeldList {
  if (!hasFields(said, HELD)) return false;
  const { records } = said as Partial<HeldList>;
  return Array.isArray(records) && records.every((one) => hasFields(one, HELD_RECORD));
}

export interface MarkerHere extends Trusting {
  readonly ledgerEpoch: number;
  readonly securedUpTo: number;
  /** Only a build for tests takes a marker for a copy that does not exist. */
  readonly acceptsStandin: boolean;
}

/** Only this gives a `VerifiedMarker`. */
export function checkMarker(said: unknown, here: MarkerHere): VerifiedMarker | FailedPart {
  if (!isMarker(said)) return 'unreadable';
  const failed = failedSignature(said, markerText(said), here.keys);
  if (failed !== null) return failed;
  if (said.ledger_epoch !== here.ledgerEpoch) return 'ledger_epoch';
  if (said.secured_up_to < here.securedUpTo) return 'secured_up_to';
  const isGood = said.source === 'offsite' || (here.acceptsStandin && said.source === 'standin');
  return isGood ? (said as VerifiedMarker) : 'source';
}

export interface InstructionHere extends Trusting {
  readonly ledgerEpoch: number;
}

/** Only this gives a `VerifiedResend`. One that would leap over an epoch would hide its floor. */
export function checkInstruction(
  said: unknown,
  here: InstructionHere,
): VerifiedResend | FailedPart {
  if (!isInstruction(said)) return 'unreadable';
  const failed = failedSignature(said, instructionText(said), here.keys);
  if (failed !== null) return failed;
  return said.ledger_epoch === here.ledgerEpoch + 1 ? (said as VerifiedResend) : 'ledger_epoch';
}

export interface HeldHere extends Trusting {
  /** That of the answer in which the list came. It is good for no other. */
  readonly serverTime: string;
}

/** Only this gives a `VerifiedHeld`. */
export function checkHeld(said: unknown, here: HeldHere): VerifiedHeld | FailedPart {
  if (!isHeldList(said)) return 'unreadable';
  const failed = failedSignature(said, heldText(said), here.keys);
  if (failed !== null) return failed;
  return said.server_time === here.serverTime ? (said as VerifiedHeld) : 'server_time';
}
