/** @jest-environment node */
import type { Transaction } from '@/storage/database';
import type { OpenMember } from '@/storage/member-files';
import { PhoneFolder } from '@/storage/node/phone';

import {
  applyMove,
  isAllowed,
  move,
  MoveRefused,
  MOVES,
  type Evidence,
  type Shown,
  type State,
} from './moves';
import type { Outgoing } from './sending';
import { openStoreOn, PLACE, rowsIn, saveAny } from './testing';
import type { VerifiedHeld, VerifiedMarker, VerifiedReceipt, VerifiedResend } from './types';

const STATES: readonly State[] = [
  'draft',
  'saved',
  'sending',
  'received',
  'held',
  'secured',
  'trimmed',
];
const PAIRS = [null, ...STATES].flatMap((from) => STATES.map((to) => [from, to] as const));

describe('the move table', () => {
  it('names each of its 14 moves once', () => {
    expect(MOVES).toHaveLength(14);
    expect(PAIRS.filter(([from, to]) => isAllowed(from, to))).toHaveLength(14);
  });

  it('never lets a household leave the phone before the server has secured it', () => {
    expect(PAIRS.filter(([from, to]) => to === 'trimmed' && isAllowed(from, to))).toEqual([
      ['secured', 'trimmed'],
    ]);
    expect(STATES.filter((to) => isAllowed('trimmed', to))).toEqual([]);
  });

  it('refuses all of the 36 other pairs of states, and a household that comes from nowhere', () => {
    const refused = PAIRS.filter(([from, to]) => !isAllowed(from, to));
    expect(refused.filter(([from]) => from !== null)).toHaveLength(36);
    expect(refused.filter(([from]) => from === null)).toHaveLength(6);
  });

  it('writes no state for a draft that begins, nor for what a run takes and gives back', () => {
    const made = PAIRS.filter(([from, to]) => {
      try {
        move(from, to);
        return true;
      } catch (error) {
        expect(error).toMatchObject({ code: 'move_refused', from, to });
        return false;
      }
    });
    expect(made).toEqual([
      [null, 'draft'],
      ['saved', 'sending'],
      ['sending', 'saved'],
    ]);
  });
});

/** Nothing of what a test tries is kept, so that the next one begins at the same point. */
class Undone extends Error {}
async function tried<T>(
  { database }: OpenMember,
  act: (transaction: Transaction) => Promise<T>,
): Promise<T> {
  let given: { readonly value: T } | null = null;
  await database
    .write(async (transaction) => {
      given = { value: await act(transaction) };
      throw new Undone();
    })
    .catch((error: unknown) => {
      if (!(error instanceof Undone)) throw error;
    });
  if (given === null) throw new Error('It was not tried.');
  return (given as { readonly value: T }).value;
}

const ANOTHER = '5d8e2a14-7c3b-4e6f-9a01-2b3c4d5e6f70';
const HEARD_AT = '2027-03-20T06:00:00.000000Z';
const TRIM_AT = '2027-03-15T06:12:49Z';

const receiptOf = ({ recordId, rev, hash }: Outgoing) =>
  ({
    record_id: recordId,
    rev,
    payload_hash: hash,
    ledger_no: 1042,
    ledger_epoch: 1,
    server_time: '2027-03-08T06:12:49.120000Z',
    key_id: '21fe31dfa154a261',
    signature: 'c2lnbmVk',
  }) as VerifiedReceipt;
const heldList = (...records: readonly { recordId: string; hash: string }[]) =>
  ({
    server_time: HEARD_AT,
    records: records.map(({ recordId, hash }) => ({ record_id: recordId, payload_hash: hash })),
    key_id: '21fe31dfa154a261',
    signature: 'c2lnbmVk',
  }) as unknown as VerifiedHeld;
const shown: Shown = {
  reference: 'K7FM-9001',
  formVersion: 1,
  headName: 'another',
  villageId: PLACE.village_id,
  savedAt: '2027-03-09T05:46:03Z',
};

/** The one right piece of evidence of each kind, for this household. */
const evidenceFor = (outgoing: Outgoing): Readonly<Record<Evidence['kind'], Evidence>> => ({
  save: { kind: 'save', rev: outgoing.rev, shown },
  receipt_verified: { kind: 'receipt_verified', receipt: receiptOf(outgoing) },
  status_verified: { kind: 'status_verified', status: 'released' },
  marker_verified: {
    kind: 'marker_verified',
    marker: { ledger_epoch: 1, secured_up_to: 2000, source: 'offsite' } as VerifiedMarker,
  },
  resend_verified: {
    kind: 'resend_verified',
    instruction: { ledger_epoch: 2, floor: 1000 } as VerifiedResend,
  },
  held_verified: { kind: 'held_verified', held: heldList(outgoing) },
  held_missing: { kind: 'held_missing', held: heldList() },
});
const KINDS = Object.keys(evidenceFor({} as Outgoing)) as Evidence['kind'][];

/** A phone with one household, whose revision 1 is stored. */
async function phoneWithOne() {
  const { store, member } = await openStoreOn(new PhoneFolder());
  const { recordId, rev, hash, bytes } = await saveAny(store);
  return { store, member, saved: { recordId, rev, hash, bytes } };
}

/** What stands on the storage before a move. Sending is Saved there, so it is no case of its own. */
const STANDING = ['nothing', 'draft', 'saved', 'received', 'held', 'secured', 'trimmed'] as const;
type OnStorage = (typeof STANDING)[number];

/** Brings about the state, and names the household and the revision that the evidence speaks of. */
async function put(
  transaction: Transaction,
  saved: Outgoing,
  state: OnStorage,
  kind: Evidence['kind'],
): Promise<Outgoing> {
  if (state === 'nothing' || state === 'draft') {
    const recordId = ANOTHER;
    if (state === 'draft') {
      await transaction.run(
        `INSERT INTO draft (record_id, base_rev, form_version, step, answers, created_at, updated_at)
         VALUES (?, 0, 1, 'review', '{}', '2027-03-08T05:46:03Z', '2027-03-08T05:46:03Z')`,
        recordId,
      );
    }
    await addRevision(transaction, recordId, 1);
    return { ...saved, recordId };
  }
  if (state !== 'saved') {
    await transaction.run(
      `INSERT INTO receipt SELECT ?, 1, ?, 1042, 1, '2027-03-08T06:12:49.120000Z', 'key',
         'signature', 'received', '2027-03-08T06:12:50Z'`,
      saved.recordId,
      saved.hash,
    );
    await transaction.run(
      'UPDATE record SET state = ?, received_rev = 1, trim_at = ? WHERE id = ?',
      state,
      TRIM_AT,
      saved.recordId,
    );
  }
  if (kind !== 'save') return saved;
  await addRevision(transaction, saved.recordId, 2);
  return { ...saved, rev: 2 };
}
const addRevision = (transaction: Transaction, recordId: string, rev: number) =>
  transaction.run(
    `INSERT INTO revision (record_id, rev, bytes, hash, form_version, saved_at)
     VALUES (?, ?, x'7b7d', 'hash', 1, '2027-03-09T05:46:03Z')`,
    recordId,
    rev,
  );

const stateIn = async (transaction: Transaction, recordId: string) => {
  const rows = await transaction.all<{ state: string }>(
    'SELECT state FROM record WHERE id = ?',
    recordId,
  );
  return rows[0]?.state ?? null;
};

/** By hand from the table of the protocol, and not from `MOVES`: what stands, the move, and why. */
const WRITTEN: readonly (readonly [OnStorage, State, Evidence['kind']])[] = [
  ['draft', 'saved', 'save'],
  ['saved', 'saved', 'save'],
  // It is in a request, and stands as Saved.
  ['saved', 'received', 'receipt_verified'],
  ['saved', 'held', 'receipt_verified'],
  ['held', 'received', 'status_verified'],
  ['received', 'secured', 'marker_verified'],
  ['held', 'secured', 'marker_verified'],
  ['secured', 'trimmed', 'held_verified'],
  ['received', 'saved', 'resend_verified'],
  ['held', 'saved', 'resend_verified'],
  ['secured', 'saved', 'resend_verified'],
  ['secured', 'saved', 'held_missing'],
];

describe('applyMove', () => {
  it.each(WRITTEN)('takes a household from %s to %s with %s', async (state, to, kind) => {
    const { member, saved } = await phoneWithOne();
    const after = await tried(member, async (transaction) => {
      const outgoing = await put(transaction, saved, state, kind);
      await applyMove(transaction, outgoing.recordId, to, evidenceFor(outgoing)[kind]);
      return stateIn(transaction, outgoing.recordId);
    });
    expect(after).toBe(to);
  });

  it('refuses every other move, whatever evidence is brought, and writes nothing', async () => {
    const { member, saved } = await phoneWithOne();
    const isWritten = (...wanted: (typeof WRITTEN)[number]) =>
      WRITTEN.some((row) => row.every((one, at) => one === wanted[at]));
    let refused = 0;
    for (const state of STANDING) {
      for (const to of STATES) {
        for (const kind of KINDS.filter((one) => !isWritten(state, to, one))) {
          const [before, error, after] = await tried(member, async (transaction) => {
            const outgoing = await put(transaction, saved, state, kind);
            const all = () => transaction.all('SELECT * FROM record ORDER BY rowid');
            const rows = await all();
            const thrown = await applyMove(
              transaction,
              outgoing.recordId,
              to,
              evidenceFor(outgoing)[kind],
            ).then(
              () => null,
              (reason: unknown) => reason,
            );
            return [rows, thrown, await all()];
          });
          expect(error).toBeInstanceOf(MoveRefused);
          const isOnItsWay = state === 'saved' && kind === 'receipt_verified';
          expect(error).toMatchObject({
            code: 'move_refused',
            from: isOnItsWay ? 'sending' : state === 'nothing' ? null : state,
            to,
          });
          expect(after).toEqual(before);
          refused += 1;
        }
      }
    }
    expect(refused).toBe(STANDING.length * STATES.length * KINDS.length - WRITTEN.length);
  });

  it('refuses evidence that is about another household, or not about this one as it is', async () => {
    const { member, saved } = await phoneWithOne();
    const another = { ...saved, recordId: ANOTHER };
    const changed = { ...saved, hash: 'f'.repeat(64) };
    const early = { ...heldList(saved), server_time: '2027-03-15T06:12:48.999999Z' };
    const undated = { ...heldList(saved), server_time: '' };
    const wrong: readonly (readonly [string, OnStorage, State, Evidence])[] = [
      [
        'a receipt for another household',
        'saved',
        'received',
        { kind: 'receipt_verified', receipt: receiptOf(another) },
      ],
      [
        'a list that names another household',
        'secured',
        'trimmed',
        { kind: 'held_verified', held: heldList(another) },
      ],
      [
        'a list that names other bytes of this one',
        'secured',
        'trimmed',
        { kind: 'held_verified', held: heldList(changed) },
      ],
      ['a list that names none', 'secured', 'trimmed', { kind: 'held_verified', held: heldList() }],
      [
        'a list from before the trim time',
        'secured',
        'trimmed',
        { kind: 'held_verified', held: early },
      ],
      ['a list without a time', 'secured', 'trimmed', { kind: 'held_verified', held: undated }],
      [
        'a list that names it, given as one that leaves it out',
        'secured',
        'saved',
        { kind: 'held_missing', held: heldList(another, saved) },
      ],
      [
        'a list from before the trim time that leaves it out',
        'secured',
        'saved',
        { kind: 'held_missing', held: { ...early, records: [] } },
      ],
      ['the revision that it has already', 'saved', 'saved', { kind: 'save', rev: 1, shown }],
      ['a revision that is not stored', 'saved', 'saved', { kind: 'save', rev: 2, shown }],
      ['a revision that leaves one out', 'saved', 'saved', { kind: 'save', rev: 3, shown }],
      ['a first revision that is not the first', 'draft', 'saved', { kind: 'save', rev: 2, shown }],
    ];
    for (const [what, state, to, evidence] of wrong) {
      const [thrown, after] = await tried(member, async (transaction) => {
        const { recordId } = await put(transaction, saved, state, 'receipt_verified');
        if (evidence.kind === 'save' && evidence.rev === 3) {
          await addRevision(transaction, recordId, 3);
        }
        const reason: unknown = await applyMove(transaction, recordId, to, evidence).then(
          () => null,
          (error: unknown) => error,
        );
        return [reason, await stateIn(transaction, recordId)];
      });
      expect([what, thrown instanceof MoveRefused, after]).toEqual([
        what,
        true,
        state === 'draft' ? null : state,
      ]);
    }
  });

  it('trims nothing that has no trim time, whatever the server holds', async () => {
    const { member, saved } = await phoneWithOne();
    await tried(member, async (transaction) => {
      await put(transaction, saved, 'secured', 'held_verified');
      await transaction.run('UPDATE record SET trim_at = NULL');
      const evidence = evidenceFor(saved).held_verified;
      await expect(applyMove(transaction, saved.recordId, 'trimmed', evidence)).rejects.toThrow(
        MoveRefused,
      );
    });
  });

  it('changes nothing but the state, and with a Save what a list shows', async () => {
    const { member, saved } = await phoneWithOne();
    const [before] = await rowsIn(member, 'record');
    const ofReceipt = await tried(member, async (transaction) => {
      await applyMove(transaction, saved.recordId, 'held', evidenceFor(saved).receipt_verified);
      return transaction.all('SELECT * FROM record');
    });
    expect(ofReceipt).toEqual([{ ...before, state: 'held' }]);
    const ofChange = await tried(member, async (transaction) => {
      const { recordId } = await put(transaction, saved, 'saved', 'save');
      const villageId = 'another village';
      const change: Shown = { ...shown, formVersion: 2, villageId };
      await applyMove(transaction, recordId, 'saved', { kind: 'save', rev: 2, shown: change });
      return transaction.all('SELECT * FROM record');
    });
    expect(ofChange).toEqual([
      {
        ...before,
        latest_rev: 2,
        form_version: 2,
        head_name: 'another',
        village_id: 'another village',
        last_saved_at: '2027-03-09T05:46:03Z',
      },
    ]);
  });

  it('takes with it all that its transaction wrote where the move is refused', async () => {
    const { member, saved } = await phoneWithOne();
    const everything = async () => [
      await rowsIn(member, 'record'),
      await rowsIn(member, 'receipt'),
      await rowsIn(member, 'phone_status'),
    ];
    const before = await everything();
    const wrong = member.database.write(async (transaction) => {
      await transaction.run("INSERT INTO phone_status VALUES ('before', 'it')");
      await put(transaction, saved, 'received', 'receipt_verified');
      await applyMove(transaction, saved.recordId, 'held', evidenceFor(saved).receipt_verified);
    });
    await expect(wrong).rejects.toThrow(MoveRefused);
    expect(await everything()).toEqual(before);
  });
});
