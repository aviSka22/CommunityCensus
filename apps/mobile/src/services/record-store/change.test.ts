/** @jest-environment node */
import { finalLocation } from '@/services/location/service';
import type { OpenMember } from '@/storage/member-files';
import { failing, Killed, PhoneFolder } from '@/storage/node/phone';

import { MoveRefused } from './moves';
import type { Outgoing } from './sending';
import type { Changed, RecordStore } from './store';
import {
  chance,
  fillIn,
  finalOf,
  killedAtEachStep,
  openFileOn,
  openStoreOn,
  PLACE,
  rowsIn,
  saveAny,
  saveOne,
  syntheticHouseholds,
} from './testing';
import type { Draft, FinalAnswers, RecordContent, VerifiedReceipt } from './types';

const households = syntheticHouseholds(3, 16);
const [household, another] = households;
if (household === undefined || another === undefined) throw new Error('No households were made.');

/** Everything that says what the phone holds of its households, and every draft. */
const holds = async (member: OpenMember) => ({
  records: await rowsIn(member, 'record'),
  revisions: await rowsIn(member, 'revision'),
  receipts: await rowsIn(member, 'receipt'),
  drafts: await rowsIn(member, 'draft'),
});

const said = (bytes: Uint8Array | undefined) =>
  JSON.parse(new TextDecoder().decode(bytes)) as RecordContent;

/** What the form gives to Save when nothing more is changed in it. */
const finalOfDraft = ({ answers, persons }: Draft): FinalAnswers =>
  finalOf(answers, Object.fromEntries(persons.map(({ id, answers: of }) => [id, of])));

async function changeHead(store: RecordStore, recordId: string, name: string) {
  await store.putAnswer(recordId, null, 'head_name', name);
  const draft = await store.getDraft(recordId);
  if (draft === null) throw new Error('No change is open.');
  return store.save(recordId, finalOfDraft(draft));
}

const receiptFor = ({ recordId, rev, hash }: Outgoing) =>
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
const RECEIVED = { to: 'received', answer: 'received', holdReason: null } as const;

async function phoneWithOne() {
  const phone = new PhoneFolder();
  const opened = await openStoreOn(phone);
  const saved = await saveOne(opened.store, household!);
  return { ...opened, phone, saved };
}

describe('a saved household that is opened to be changed', () => {
  it('shows every answer of its newest revision, and stays saved as it is', async () => {
    const { store, member } = await openStoreOn(new PhoneFolder());
    const { draftId, final } = await fillIn(store, household!);
    const { recordId, bytes } = await store.save(draftId, { ...final, atHome: 'no' });
    const before = await holds(member);
    const draft = await store.openChangeDraft(recordId);
    expect(draft).toEqual({
      recordId,
      baseRev: 1,
      formVersion: 1,
      position: { page: 'review', person: null, code: null },
      step: 'review',
      answers: final.answers,
      persons: said(bytes).persons,
      atHome: 'no',
      place: PLACE,
      location: { rule: 'off', reading: null, state: 'none' },
      onlineCheck: null,
      consentAt: '2027-03-08T05:40:12Z',
      createdAt: '2027-03-08T05:46:03Z',
      updatedAt: '2027-03-08T05:46:03Z',
    });
    expect(draft.persons).toHaveLength(household!.members.length);
    expect(await store.getDraft(recordId)).toEqual(draft);
    expect(await store.listDrafts()).toEqual([draft]);
    expect(await holds(member)).toEqual({ ...before, drafts: [expect.anything()] });
    expect(await store.countWaiting()).toBe(1);
  });

  it('is changed with the same functions as a new one, and the revision never sees it', async () => {
    const { store, member, saved } = await phoneWithOne();
    const before = await holds(member);
    await store.openChangeDraft(saved.recordId);
    await store.putAnswer(saved.recordId, null, 'head_name', 'another');
    const personId = await store.addPerson(saved.recordId);
    await store.putAnswer(saved.recordId, personId, 'name', 'one more');
    await store.putPlace(saved.recordId, { ...PLACE, village_id: 'another village' });
    expect(await store.getDraft(saved.recordId)).toMatchObject({
      baseRev: 1,
      answers: { head_name: 'another' },
      place: { village_id: 'another village' },
    });
    const { records, revisions } = await holds(member);
    expect({ records, revisions }).toEqual({
      records: before.records,
      revisions: before.revisions,
    });
  });

  it('is told to those who show drafts, and only when it is there', async () => {
    const { store, saved } = await phoneWithOne();
    const told: string[] = [];
    store.subscribe((what) => told.push(what));
    await store.openChangeDraft(saved.recordId);
    expect(told).toEqual(['drafts']);
    await expect(store.openChangeDraft(saved.recordId)).rejects.toThrow();
    expect(told).toEqual(['drafts']);
  });

  it('is refused where there is nothing to change, or no longer', async () => {
    const { store, member, saved } = await phoneWithOne();
    const { recordId: unsaved } = await store.createDraft(1, 'meeting');
    for (const recordId of ['none', unsaved]) {
      await expect(store.openChangeDraft(recordId)).rejects.toMatchObject({ trouble: 'not_there' });
    }
    for (const state of ['received', 'held', 'secured', 'trimmed']) {
      await member.database.write((transaction) =>
        transaction.run('UPDATE record SET state = ? WHERE id = ?', state, saved.recordId),
      );
      const before = await holds(member);
      await expect(store.openChangeDraft(saved.recordId)).rejects.toMatchObject({
        trouble: 'not_saved',
      });
      expect(await holds(member)).toEqual(before);
    }
  });

  it('is opened once: the change that is open is never written over', async () => {
    const { store, member, saved } = await phoneWithOne();
    await store.openChangeDraft(saved.recordId);
    await store.putAnswer(saved.recordId, null, 'head_name', 'another');
    const before = await holds(member);
    await expect(store.openChangeDraft(saved.recordId)).rejects.toMatchObject({
      trouble: 'already_open',
    });
    expect(await holds(member)).toEqual(before);
    expect(before.drafts).toHaveLength(1);
  });

  it('is not made from bytes that the storage has spoilt', async () => {
    const { store, member, saved } = await phoneWithOne();
    await member.database.write(async (transaction) => {
      const guards = await transaction.all<{ name: string }>(
        "SELECT name FROM sqlite_master WHERE type = 'trigger' AND tbl_name = 'revision'",
      );
      for (const { name } of guards) await transaction.run(`DROP TRIGGER ${name}`);
      const spoilt = new TextEncoder().encode('{"answers":{},"persons":[]}');
      await transaction.run('UPDATE revision SET bytes = ?', spoilt);
    });
    await expect(store.openChangeDraft(saved.recordId)).rejects.toMatchObject({
      trouble: 'storage_failed',
    });
    expect(await rowsIn(member, 'draft')).toEqual([]);
  });
});

describe('a household and the request that it is in', () => {
  it('is not opened while it is on its way, and can be as soon as it has come back', async () => {
    const { store, member, saved } = await phoneWithOne();
    const { sending } = store;
    const before = await holds(member);
    const picked = await sending.pick(20);
    expect(sending.inFlight.ids()).toEqual([saved.recordId]);
    await expect(store.openChangeDraft(saved.recordId)).rejects.toMatchObject({
      trouble: 'sending',
    });
    expect(await holds(member)).toEqual(before);
    let isSettled = false;
    const settled = sending.inFlight.whenSettled(saved.recordId).then(() => (isSettled = true));
    await Promise.resolve();
    expect(isSettled).toBe(false);
    sending.letGo(picked);
    await settled;
    expect(sending.inFlight.ids()).toEqual([]);
    expect(await store.openChangeDraft(saved.recordId)).toMatchObject({ baseRev: 1 });
  });

  it('is not opened any more where the request brought a receipt', async () => {
    const { store, saved } = await phoneWithOne();
    const [picked] = await store.sending.pick(20);
    const settled = store.sending.inFlight.whenSettled(saved.recordId);
    await store.sending.keep(receiptFor(picked!), RECEIVED);
    store.sending.letGo([picked!]);
    await settled;
    await expect(store.openChangeDraft(saved.recordId)).rejects.toMatchObject({
      trouble: 'not_saved',
    });
  });

  it('is not picked while its change is open, and the others go past it', async () => {
    const { store, saved } = await phoneWithOne();
    const next = await saveOne(store, another!);
    await store.openChangeDraft(saved.recordId);
    const picked = await store.sending.pick(20);
    expect(picked.map(({ recordId }) => recordId)).toEqual([next.recordId]);
    store.sending.letGo(picked);
    // A form that was never saved holds nothing back.
    await store.createDraft(1, 'meeting');
    await store.discardChangeDraft(saved.recordId);
    const again = await store.sending.pick(20);
    expect(again.map(({ recordId }) => recordId)).toEqual([saved.recordId, next.recordId]);
  });

  it('is either on its way or open, whichever of the two was asked for first', async () => {
    for (const isPickedFirst of [true, false]) {
      const { store, saved } = await phoneWithOne();
      const open = () => store.openChangeDraft(saved.recordId).catch(() => null);
      const pick = () => store.sending.pick(20);
      const [picked, draft] = isPickedFirst
        ? await Promise.all([pick(), open()])
        : await Promise.all([open(), pick()]).then(([opened, taken]) => [taken, opened] as const);
      expect([picked.length, draft === null]).toEqual(isPickedFirst ? [1, true] : [0, false]);
      expect(store.sending.inFlight.has(saved.recordId)).toBe(isPickedFirst);
    }
  });

  it('is not left on its way where the storage failed while it was picked', async () => {
    const { store, phone, saved } = await phoneWithOne();
    phone.fault = failing(/COMMIT$/, 10);
    await expect(store.sending.pick(20)).rejects.toThrow();
    phone.fault = () => undefined;
    expect(store.sending.inFlight.ids()).toEqual([]);
    expect(await store.openChangeDraft(saved.recordId)).toMatchObject({ baseRev: 1 });
  });
});

describe('the Save of a change', () => {
  it('writes the next revision beside the first, which stays byte for byte', async () => {
    const { store, member, saved } = await phoneWithOne();
    const before = await holds(member);
    await store.openChangeDraft(saved.recordId);
    const change = await changeHead(store, saved.recordId, 'another');
    expect(change).toMatchObject({
      recordId: saved.recordId,
      rev: 2,
      reference: saved.reference,
    });
    expect(said(change.bytes)).toEqual({
      ...said(saved.bytes),
      rev: 2,
      answers: { ...said(saved.bytes).answers, head_name: 'another' },
    });
    const after = await holds(member);
    expect(after.revisions).toHaveLength(2);
    expect(after.revisions[0]).toEqual(before.revisions[0]);
    expect(after.records).toEqual([
      { ...before.records[0], latest_rev: 2, head_name: 'another', state: 'saved' },
    ]);
    expect(after.drafts).toEqual([]);
    expect((await store.verifyAllHashes()).wrong).toEqual([]);
    expect(await store.countWaiting()).toBe(1);
  });

  it('gives the second of two taps what the first has saved', async () => {
    const { store, member, saved } = await phoneWithOne();
    const { recordId } = saved;
    const final = finalOfDraft(await store.openChangeDraft(recordId));
    const [first, second] = await Promise.all([
      store.save(recordId, final),
      store.save(recordId, final),
    ]);
    expect(first).toMatchObject({ recordId, rev: 2 });
    expect(second).toEqual(first);
    expect(await rowsIn(member, 'revision')).toHaveLength(2);
  });

  it('is what is sent, under the number that the household had', async () => {
    const { store, member, saved } = await phoneWithOne();
    await store.openChangeDraft(saved.recordId);
    const { recordId, rev, hash, bytes } = await changeHead(store, saved.recordId, 'another');
    expect(await store.sending.pick(20)).toEqual([{ recordId, rev, hash, bytes }]);
    const next = await saveAny(store);
    expect([saved.reference, next.reference]).toEqual(['K7FM-0001', 'K7FM-0002']);
    expect(await rowsIn(member, 'phone_status')).toContainEqual({
      key: 'ref_counter',
      value: '2',
    });
  });

  it('keeps the place of the household in the queue, and the time of its first Save', async () => {
    let now = new Date('2027-03-08T05:46:03Z');
    const phone = new PhoneFolder();
    const { store } = await openStoreOn(phone, undefined, undefined, { now: () => now });
    const first = await saveAny(store);
    now = new Date('2027-03-08T06:00:00Z');
    const second = await saveAny(store);
    now = new Date('2027-03-08T07:00:00Z');
    await store.openChangeDraft(first.recordId);
    await changeHead(store, first.recordId, 'another');
    expect(await store.getRecord(first.recordId)).toMatchObject({
      firstSavedAt: '2027-03-08T05:46:03Z',
      lastSavedAt: '2027-03-08T07:00:00Z',
    });
    const picked = await store.sending.pick(20);
    expect(picked.map(({ recordId }) => recordId)).toEqual([first.recordId, second.recordId]);
  });

  it('can be changed again, each time from the newest', async () => {
    const { store, member, saved } = await phoneWithOne();
    for (const [rev, name] of [
      [2, 'second'],
      [3, 'third'],
      [4, 'fourth'],
    ] as const) {
      const earlier = await rowsIn(member, 'revision');
      const draft = await store.openChangeDraft(saved.recordId);
      expect(draft.baseRev).toBe(rev - 1);
      expect(await changeHead(store, saved.recordId, name)).toMatchObject({ rev });
      expect((await rowsIn(member, 'revision')).slice(0, -1)).toEqual(earlier);
    }
  });

  it('leads the member back to no earlier place, but follows a change of the last', async () => {
    let now = Date.parse('2027-03-08T05:46:03Z');
    const clock = { now: () => new Date((now += 60_000)) };
    const { store } = await openStoreOn(new PhoneFolder(), undefined, undefined, clock);
    const first = await saveAny(store);
    const elsewhere = { ...PLACE, village_id: '11111111-0000-5000-8000-000000000005' };
    const { recordId: last } = await store.createDraft(1, 'meeting');
    await store.putPlace(last, elsewhere);
    await store.save(last, finalOf({ sub_community: 'billava' }));
    await store.openChangeDraft(first.recordId);
    expect(await store.lastPlace()).toEqual(elsewhere);
    await store.putAnswer(first.recordId, null, 'sub_community', 'namadhari');
    await changeHead(store, first.recordId, 'another');
    expect(await store.lastPlace()).toEqual(elsewhere);
    expect(await store.lastSubCommunity()).toBe('billava');
    await store.openChangeDraft(last);
    await store.putPlace(last, PLACE);
    await store.putAnswer(last, null, 'sub_community', 'namadhari');
    await changeHead(store, last, 'another');
    expect(await store.lastPlace()).toEqual(PLACE);
    expect(await store.lastSubCommunity()).toBe('namadhari');
  });

  it('keeps no household whose family does not agree any more', async () => {
    const { store, member, saved } = await phoneWithOne();
    const draft = await store.openChangeDraft(saved.recordId);
    const before = await holds(member);
    const without = finalOfDraft({ ...draft, answers: { ...draft.answers, consent_count: 'no' } });
    await expect(store.save(saved.recordId, without)).rejects.toMatchObject({
      trouble: 'consent_missing',
    });
    expect(await holds(member)).toEqual(before);
  });

  it('writes nothing where the server has the household, and keeps the change open', async () => {
    const { store, member, saved } = await phoneWithOne();
    const draft = await store.openChangeDraft(saved.recordId);
    await member.database.write((transaction) =>
      transaction.run("UPDATE record SET state = 'received' WHERE id = ?", saved.recordId),
    );
    const before = await holds(member);
    await expect(store.save(saved.recordId, finalOfDraft(draft))).rejects.toThrow(MoveRefused);
    expect(await holds(member)).toEqual(before);
    expect(before.drafts).toHaveLength(1);
  });

  it('never writes over a revision that came meanwhile', async () => {
    const { store, member, saved } = await phoneWithOne();
    const draft = await store.openChangeDraft(saved.recordId);
    await member.database.write(async (transaction) => {
      await transaction.run(
        `INSERT INTO revision SELECT record_id, 2, bytes, hash, form_version, saved_at
         FROM revision`,
      );
      await transaction.run('UPDATE record SET latest_rev = 2');
    });
    const before = await holds(member);
    await expect(store.save(saved.recordId, finalOfDraft(draft))).rejects.toThrow();
    expect(await holds(member)).toEqual(before);
  });
});

describe('where a household is', () => {
  const at = '2027-03-08T05:46:03Z';
  const reading = { lat_ud: 12_300_001, lon_ud: 76_600_002, accuracy_m: 9, at };
  it.each<[string, Pick<RecordContent, 'location' | 'flags'>]>([
    ['a reading', { location: reading, flags: [] }],
    ['met somewhere else', { location: { reason: 'met_elsewhere' }, flags: [] }],
    ['not looked for there', { location: { reason: 'rule_off' }, flags: [] }],
    ['none was found', { location: { reason: 'no_reading' }, flags: [] }],
    ['refused, where it is only tried', { location: { reason: 'permission_refused' }, flags: [] }],
    ...(['no_signal_indoors', 'permission_refused', 'entered_later'] as const).map(
      (reason): [string, Pick<RecordContent, 'location' | 'flags'>] => [
        `asked for, ${reason}`,
        { location: { reason }, flags: ['location_missing'] },
      ],
    ),
  ])('is said again by the Save of its change: %s', async (_what, before) => {
    const { store } = await openStoreOn(new PhoneFolder());
    const isElsewhere = 'reason' in before.location && before.location.reason === 'met_elsewhere';
    const atHome = isElsewhere ? 'no' : 'yes';
    const { draftId, final } = await fillIn(store, household!);
    const { recordId } = await store.save(draftId, { ...final, ...before, atHome });
    const { location } = await store.openChangeDraft(recordId);
    expect(finalLocation({ atHome, location })).toEqual(before);
  });
});

describe('a change that is given up', () => {
  it('goes, and leaves the household as it was before it was opened', async () => {
    const { store, member, saved } = await phoneWithOne();
    const before = await holds(member);
    await store.openChangeDraft(saved.recordId);
    await store.putAnswer(saved.recordId, null, 'head_name', 'another');
    await store.discardChangeDraft(saved.recordId);
    expect(await holds(member)).toEqual(before);
    // Of a second tap.
    await store.discardChangeDraft(saved.recordId);
    expect(await holds(member)).toEqual(before);
  });

  it('says that its household waits again, for nothing else would start the sending', async () => {
    const { store, saved } = await phoneWithOne();
    await store.openChangeDraft(saved.recordId);
    expect(await store.sending.pick(20)).toEqual([]);
    const told: Changed[] = [];
    store.subscribe((what) => told.push(what));
    await store.discardChangeDraft(saved.recordId);
    expect(told).toEqual(['drafts', 'saved']);
    expect(await store.sending.pick(20)).toHaveLength(1);
  });

  it('is never a form of a household that was not saved, nor another change', async () => {
    const { store, member, saved } = await phoneWithOne();
    const other = await saveOne(store, another!);
    await store.openChangeDraft(saved.recordId);
    await store.openChangeDraft(other.recordId);
    const { draftId } = await fillIn(store, another!);
    const before = await holds(member);
    await expect(store.discardChangeDraft(draftId)).rejects.toMatchObject({ trouble: 'not_saved' });
    await store.discardChangeDraft('none');
    expect(await holds(member)).toEqual(before);
    await store.discardChangeDraft(other.recordId);
    expect((await rowsIn(member, 'draft')).map((row) => row['record_id'])).toEqual([
      saved.recordId,
      draftId,
    ]);
  });
});

/** The app is ended at one statement after another, and started again on what was left. */
describe('an app that is ended', () => {
  /** A phone with a household that was changed once, and with its next change half-way or not. */
  async function prepared(isOpen: boolean) {
    const { store, member, phone, saved } = await phoneWithOne();
    await store.openChangeDraft(saved.recordId);
    await changeHead(store, saved.recordId, 'second');
    if (isOpen) {
      await store.openChangeDraft(saved.recordId);
      await store.putAnswer(saved.recordId, null, 'head_name', 'third');
    }
    const before = await holds(member);
    await member.database.close();
    return { phone, before, recordId: saved.recordId };
  }

  it('while a change is opened has it whole or not at all, and the household as it was', async () => {
    const { phone, before, recordId } = await prepared(false);
    const seen = new Set<number>();
    const kills = await killedAtEachStep(
      phone,
      openStoreOn,
      ({ store }) => store.openChangeDraft(recordId),
      async (left) => {
        const file = await openFileOn(left);
        const asLeft = await holds(file);
        expect({ ...asLeft, drafts: [] }).toEqual(before);
        seen.add(asLeft.drafts.length);
        await file.database.close();
        // Nothing was changed in it yet, so the next start takes it back (S18). The member asks for
        // it again.
        const { store, member } = await openStoreOn(left);
        expect(await holds(member)).toEqual(before);
        const draft = await store.openChangeDraft(recordId);
        expect(draft).toMatchObject({ baseRev: 2, answers: { head_name: 'second' } });
      },
    );
    expect(kills).toBeGreaterThan(3);
    expect([...seen].sort()).toEqual([0, 1]);
  });

  it('during the Save of a change loses neither the change nor a revision', async () => {
    const { phone, before, recordId } = await prepared(true);
    const seen = new Set<number>();
    const kills = await killedAtEachStep(
      phone,
      openStoreOn,
      async ({ store }) => {
        const draft = await store.getDraft(recordId);
        await store.save(recordId, finalOfDraft(draft!));
      },
      async (left) => {
        const { store, member } = await openStoreOn(left);
        const after = await holds(member);
        expect(after.revisions.slice(0, 2)).toEqual(before.revisions);
        seen.add(after.revisions.length);
        if (after.revisions.length === 2) {
          expect(after).toEqual(before);
          // The member taps again.
          const draft = await store.getDraft(recordId);
          expect(await store.save(recordId, finalOfDraft(draft!))).toMatchObject({ rev: 3 });
        } else {
          expect(after.drafts).toEqual([]);
          expect(after.records).toMatchObject([
            { state: 'saved', latest_rev: 3, head_name: 'third' },
          ]);
        }
        expect((await store.verifyAllHashes()).wrong).toEqual([]);
        const [sent] = await store.sending.pick(20);
        expect(said(sent?.bytes)).toMatchObject({ rev: 3, answers: { head_name: 'third' } });
      },
    );
    expect(kills).toBeGreaterThan(8);
    expect([...seen].sort()).toEqual([2, 3]);
  });

  it('while a change is given up has it whole or not at all, and the household as it was', async () => {
    const { phone, before, recordId } = await prepared(true);
    const seen = new Set<number>();
    await killedAtEachStep(
      phone,
      openStoreOn,
      ({ store }) => store.discardChangeDraft(recordId),
      async (left) => {
        const { member } = await openStoreOn(left);
        const after = await holds(member);
        seen.add(after.drafts.length);
        expect(after).toEqual(after.drafts.length === 0 ? { ...before, drafts: [] } : before);
      },
    );
    expect([...seen].sort()).toEqual([0, 1]);
  });
});

describe('households that are saved, changed, sent and given back in any order', () => {
  /** Each walk is one phone, whose app is ended now and then. The seed is in the test's name. */
  it.each([1, 2, 3, 4, 5, 6, 7, 8])('keep every revision and one state (seed %i)', async (seed) => {
    const pick = chance(seed);
    const phone = new PhoneFolder();
    let { store, member } = await openStoreOn(phone);
    /** Every revision that ever stood, by its household. */
    const known = new Map<string, string[]>();
    let away: readonly Outgoing[] = [];
    const recordIds = () => [...known.keys()];
    const change = async (act: (recordId: string) => Promise<unknown>) => {
      if (known.size > 0) await act(pick(recordIds())).catch(() => undefined);
    };
    const steps: Readonly<Record<string, () => Promise<unknown>>> = {
      save: async () => {
        const { recordId, hash } = await saveAny(store);
        known.set(recordId, [hash]);
      },
      open: () => change((recordId) => store.openChangeDraft(recordId)),
      answer: () =>
        change((recordId) =>
          store.putAnswer(recordId, null, 'head_name', pick(['one', 'two', 'three'])),
        ),
      saveChange: () =>
        change(async (recordId) => {
          const draft = await store.getDraft(recordId);
          if (draft === null) return;
          const { hash } = await store.save(recordId, finalOfDraft(draft));
          known.get(recordId)?.push(hash);
        }),
      discard: () => change((recordId) => store.discardChangeDraft(recordId)),
      take: async () => {
        if (away.length === 0) away = await store.sending.pick(pick([1, 2, 20]));
      },
      answered: async () => {
        for (const one of away) {
          if (pick([true, false])) await store.sending.keep(receiptFor(one), RECEIVED);
        }
        store.sending.letGo(away);
        away = [];
      },
      restart: async () => {
        expect(() => phone.kill()).toThrow(Killed);
        away = [];
        ({ store, member } = await openStoreOn(phone));
      },
    };
    const order = Object.keys(steps).filter((name) => name !== 'restart');
    for (let step = 0; step < 120; step += 1) {
      await steps[step % 40 === 39 ? 'restart' : pick(order)]?.();
      const { records, revisions, receipts, drafts } = await holds(member);
      for (const [recordId, hashes] of known) {
        const mine = revisions.filter((row) => row['record_id'] === recordId);
        expect(mine.map((row) => row['hash'])).toEqual(hashes);
        const record = records.find((row) => row['id'] === recordId);
        const hasReceipt = receipts.some((row) => row['record_id'] === recordId);
        expect(record).toMatchObject({
          latest_rev: hashes.length,
          state: hasReceipt ? 'received' : 'saved',
        });
        const isOpen = drafts.some((row) => row['record_id'] === recordId);
        // What the server has is not being changed, and nothing on its way is.
        expect(isOpen && (hasReceipt || store.sending.inFlight.has(recordId))).toBe(false);
      }
      expect(records).toHaveLength(known.size);
    }
    expect((await store.verifyAllHashes()).wrong).toEqual([]);
    expect([...known.values()].some((hashes) => hashes.length > 1)).toBe(true);
  });
});
