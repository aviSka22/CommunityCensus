/** @jest-environment node */
import { createHash } from 'node:crypto';

import { currentName } from '@/storage/member-files';
import { failing, Killed, PhoneFolder } from '@/storage/node/phone';

import { RecordStoreError, type Changed, type RecordStore } from './store';
import {
  ANNA,
  BINA,
  fillIn,
  finalOf,
  openStoreOn,
  PHONE,
  PLACE,
  rowsIn,
  rowsOf,
  saveAny,
  syntheticHouseholds,
  type SyntheticHousehold,
} from './testing';
import type { FinalAnswers, RecordContent } from './types';

const [household, another] = syntheticHouseholds(2) as [SyntheticHousehold, SyntheticHousehold];

const contentOf = (bytes: Uint8Array) =>
  JSON.parse(new TextDecoder().decode(bytes)) as RecordContent;
const trouble = (what: RecordStoreError['trouble']) => new RecordStoreError(what);
/** What is on the phone after the app was ended and started again. */
const restarted = async (phone: PhoneFolder) => (await openStoreOn(phone)).store;

describe('a draft', () => {
  it('keeps every answer as it was given, and is there after the app was killed', async () => {
    const phone = new PhoneFolder();
    const { store } = await openStoreOn(phone);
    const { recordId } = await store.createDraft(1, 'meeting');
    await store.putProgress(recordId, { atHome: 'yes', step: 'consent' });
    await store.putProgress(recordId, { consentAt: '2027-03-08T05:40:12Z' });
    await store.putPlace(recordId, PLACE);
    await store.putLocation(recordId, { rule: 'try', reading: null, state: 'none' });
    const onlineCheck = {
      ...{ mobile: '0123456789', counted: true, date: '2027-02-27', day: '2027-03-08' },
      taluk: { id: PLACE.taluk_id, names: null },
    };
    await store.putOnlineCheck(recordId, onlineCheck);
    await store.putAnswer(recordId, null, 'head_name', ' ಎನ್.  ಮಹೇಶ');
    await store.putAnswer(recordId, null, 'income_band', null);
    const first = await store.addPerson(recordId);
    const second = await store.addPerson(recordId);
    const third = await store.addPerson(recordId);
    await store.putAnswer(recordId, second, 'birth', { age: 40 });
    await store.putAnswer(recordId, second, 'birth', { age: 41 });
    await store.removePerson(recordId, first);
    expect(() => phone.kill()).toThrow(Killed);
    expect(await (await restarted(phone)).listDrafts()).toEqual([
      {
        recordId,
        baseRev: 0,
        formVersion: 1,
        position: { page: 'consent', person: second, code: 'birth' },
        step: 'consent',
        atHome: 'yes',
        consentAt: '2027-03-08T05:40:12Z',
        place: PLACE,
        location: { rule: 'try', reading: null, state: 'none' },
        onlineCheck,
        answers: { head_name: ' ಎನ್.  ಮಹೇಶ', income_band: null },
        persons: [
          { id: second, answers: { birth: { age: 41 } } },
          { id: third, answers: {} },
        ],
        createdAt: '2027-03-08T05:46:03Z',
        updatedAt: '2027-03-08T05:46:03Z',
      },
    ]);
  });

  it('takes all that one act of the form does, or nothing of it', async () => {
    const act = async (phone: PhoneFolder, draftId: string, store: RecordStore) => {
      await store.updateDraft(draftId, ({ answers, persons }) => ({
        answers: { ...answers, respondent: 'p2' },
        persons: [...persons, { id: 'p2', answers: { lives_where: 'here' }, presets: ['here'] }],
        presets: ['respondent'],
      }));
    };
    const started = async () => {
      const phone = new PhoneFolder();
      const { store } = await openStoreOn(phone);
      const { recordId } = await store.createDraft(1, 'members');
      await store.putAnswer(recordId, null, 'land', 'none');
      return { phone, store, recordId };
    };
    const whole = await started();
    const steps: string[] = [];
    whole.phone.fault = (step) => void steps.push(step);
    await act(whole.phone, whole.recordId, whole.store);
    const commit = steps.findIndex((step) => step.endsWith('COMMIT'));
    expect(commit).toBeGreaterThan(1);
    for (const at of steps.keys()) {
      const { phone, store, recordId } = await started();
      let step = -1;
      phone.fault = () => {
        step += 1;
        if (step === at) phone.kill();
      };
      await act(phone, recordId, store).catch(() => undefined);
      phone.fault = () => undefined;
      const { answers, persons, presets } = (await (await restarted(phone)).getDraft(recordId))!;
      expect({ answers, persons, presets }).toEqual(
        at > commit
          ? {
              answers: { land: 'none', respondent: 'p2' },
              persons: [{ id: 'p2', answers: { lives_where: 'here' }, presets: ['here'] }],
              presets: ['respondent'],
            }
          : { answers: { land: 'none' }, persons: [], presets: undefined },
      );
    }
  });

  it('is told of when it comes, and each time that something is written in it', async () => {
    const { store } = await openStoreOn(new PhoneFolder());
    const changes: Changed[] = [];
    store.subscribe((what) => changes.push(what));
    const { recordId } = await store.createDraft(1, 'meeting');
    expect(changes).toEqual(['drafts']);
    await store.putAnswer(recordId, null, 'land', 'none');
    await store.putPlace(recordId, PLACE);
    expect(changes).toEqual(['drafts', 'drafts', 'drafts']);
  });

  it('is erased as an empty one only while nothing at all was given in it', async () => {
    const { store } = await openStoreOn(new PhoneFolder());
    const { recordId: empty } = await store.createDraft(1, 'meeting');
    const given: readonly ((draftId: string) => Promise<unknown>)[] = [
      (draftId) => store.putProgress(draftId, { atHome: 'no' }),
      (draftId) => store.putProgress(draftId, { consentAt: '2027-03-08T05:40:12Z' }),
      (draftId) => store.putPlace(draftId, PLACE),
      (draftId) => store.putAnswer(draftId, null, 'consent_count', null),
      (draftId) => store.addPerson(draftId),
    ];
    for (const give of given) {
      const { recordId } = await store.createDraft(1, 'meeting');
      await give(recordId);
      const before = await store.getDraft(recordId);
      expect(await store.eraseEmptyDraft(recordId)).toBe(false);
      expect(await store.getDraft(recordId)).toEqual(before);
    }
    expect(await store.eraseEmptyDraft(empty)).toBe(true);
    // It is gone, and so it is if it is asked for again.
    expect(await store.eraseEmptyDraft(empty)).toBe(true);
    expect(await store.getDraft(empty)).toBeNull();
    expect(await store.listDrafts()).toHaveLength(given.length);
  });

  it('that is not there takes no answer', async () => {
    const { store } = await openStoreOn(new PhoneFolder());
    const { recordId } = await store.createDraft(1, 'meeting');
    await expect(store.putAnswer('none', null, 'land', 'none')).rejects.toEqual(
      trouble('not_there'),
    );
    await expect(store.putAnswer(recordId, 'none', 'work', 'home')).rejects.toEqual(
      trouble('not_there'),
    );
    expect(await store.getDraft('none')).toBeNull();
  });
});

describe('Save', () => {
  it('writes the record and its bytes down, and closes the draft', async () => {
    const phone = new PhoneFolder();
    const { store, index } = await openStoreOn(phone);
    const changes: Changed[] = [];
    const { draftId, final } = await fillIn(store, household);
    const { persons = [] } = (await store.getDraft(draftId)) ?? {};
    store.subscribe((what) => changes.push(what));
    const location = {
      ...{ lat_ud: 12_971_600, lon_ud: 77_594_600 },
      ...{ accuracy_m: 18, at: '2027-03-08T05:41:00Z' },
    };
    const saved = await store.save(draftId, { ...final, location });
    expect(saved).toMatchObject({ recordId: draftId, rev: 1, reference: 'K7FM-0001' });
    expect(changes).toEqual(['drafts', 'records', 'saved']);

    // Nothing of it was only in memory.
    expect(() => phone.kill()).toThrow(Killed);
    const after = await restarted(phone);
    const revision = await after.readRevision(draftId, 1);
    expect(revision?.bytes).toEqual(saved.bytes);
    expect(revision?.hash).toBe(createHash('sha256').update(saved.bytes).digest('hex'));
    expect(contentOf(saved.bytes)).toEqual({
      format: 1,
      record_id: draftId,
      rev: 1,
      reference: 'K7FM-0001',
      form_version: 1,
      member_id: ANNA,
      device_id: PHONE.id,
      app: { build: 42, version: '0.1.0' },
      saved_at: '2027-03-08T05:46:03Z',
      consent: final.consent,
      place: PLACE,
      answers: final.answers,
      persons,
      location,
      flags: [],
      at_home: 'yes',
    });
    expect(await after.listRecords()).toEqual([
      {
        id: draftId,
        reference: 'K7FM-0001',
        state: 'saved',
        latestRev: 1,
        headName: household.members[0]?.name_kn,
        villageId: PLACE.village_id,
        firstSavedAt: '2027-03-08T05:46:03Z',
        lastSavedAt: '2027-03-08T05:46:03Z',
      },
    ]);
    expect(await after.listDrafts()).toEqual([]);
    expect(await after.countWaiting()).toBe(1);
    expect(await after.lastPlace()).toEqual(PLACE);
    expect(index.of(ANNA)).toMatchObject({ files: [{ waiting: 1 }], refReservedTo: 10 });
  });

  it('makes one record of two taps, and gives both the same answer', async () => {
    const { store } = await openStoreOn(new PhoneFolder());
    const { draftId, final } = await fillIn(store, household);
    const [one, two] = await Promise.all([store.save(draftId, final), store.save(draftId, final)]);
    expect(two).toEqual(one);
    expect(await store.save(draftId, finalOf({ head_name: 'another' }))).toEqual(one);
    expect(await store.listRecords()).toHaveLength(1);
    expect(await store.verifyAllHashes()).toEqual({ looked: 1, wrong: [] });
  });

  it('refuses what is not there, and content that is not the format, and keeps the draft', async () => {
    const { store } = await openStoreOn(new PhoneFolder());
    await expect(store.save('none', finalOf({}))).rejects.toEqual(trouble('not_there'));
    const { draftId, final } = await fillIn(store, household);
    const before = await store.getDraft(draftId);
    const wrong: FinalAnswers[] = [
      { ...final, answers: { ...final.answers, q1: 1.5 } },
      { ...final, persons: {} },
      // Somebody whom the draft does not hold would be left out of the record.
      { ...final, persons: { ...final.persons, [draftId]: {} } },
      { ...final, consent: { at: 'today', notice_version: 1 } },
    ];
    for (const one of wrong) {
      await expect(store.save(draftId, one)).rejects.toEqual(trouble('not_recordable'));
    }
    const { recordId: placeless } = await store.createDraft(1, 'meeting');
    await expect(store.save(placeless, finalOf({}))).rejects.toEqual(trouble('not_recordable'));
    expect(await store.getDraft(draftId)).toEqual(before);
    expect(await store.listRecords()).toEqual([]);
    // The next one takes the first number all the same.
    expect((await store.save(draftId, final)).reference).toBe('K7FM-0001');
  });
});

describe('Save without the consent of the family', () => {
  const [AGREES, NOTICE] = ['consent_count', 'notice_version'];
  const without = (from: object, key: string) =>
    Object.fromEntries(Object.entries(from).filter(([name]) => name !== key));

  it.each<[string, (final: FinalAnswers) => object]>([
    ['nobody was asked', ({ answers }) => ({ answers: without(answers, AGREES) })],
    ['there is no answer', ({ answers }) => ({ answers: { ...answers, [AGREES]: null } })],
    ['the answer is no', ({ answers }) => ({ answers: { ...answers, [AGREES]: 'no' } })],
    ['no notice is named', ({ consent }) => ({ consent: without(consent, NOTICE) })],
    ['the notice has no number', ({ consent }) => ({ consent: { ...consent, [NOTICE]: 0 } })],
  ])('is refused where %s, and changes nothing', async (_what, change) => {
    const { store, member } = await openStoreOn(new PhoneFolder());
    const { draftId, final } = await fillIn(store, household);
    const everything = async () => [await rowsIn(member, 'draft'), await rowsOf(member)];
    const before = await everything();
    const wrong = { ...final, ...change(final) };
    await expect(store.save(draftId, wrong)).rejects.toEqual(trouble('consent_missing'));
    expect(await everything()).toEqual(before);
    // The same form is saved as soon as nothing is missing.
    const saved = await store.save(draftId, final);
    expect(saved.reference).toBe('K7FM-0001');
    // The second of two taps is told of the record, whatever it brings.
    expect(await store.save(draftId, wrong)).toEqual(saved);
  });
});

describe('what the next form begins with', () => {
  const elsewhere = { ...PLACE, village_id: '11111111-0000-5000-8000-000000000005' };

  it('is the place of the last household saved, or of an open draft that is newer', async () => {
    const phone = new PhoneFolder();
    let second = 0;
    const clock = { now: () => new Date(Date.UTC(2027, 2, 8, 5, 46, (second += 1))) };
    const { store } = await openStoreOn(phone, ANNA, undefined, clock);
    expect(await store.lastPlace()).toBeNull();
    const { recordId: early } = await store.createDraft(1, 'place');
    expect(await store.lastPlace()).toBeNull();
    await store.putPlace(early, elsewhere);
    expect(await store.lastPlace()).toEqual(elsewhere);
    // That draft is older than this household.
    await saveAny(store);
    expect(await store.lastPlace()).toEqual(PLACE);
    await store.createDraft(1, 'place');
    expect(await store.lastPlace()).toEqual(PLACE);
    // It was only opened, and the phone looked for its place. Nobody worked on it.
    await store.putLocation(early, { rule: 'try', reading: null, state: 'none' });
    expect(await store.lastPlace()).toEqual(PLACE);
    // It is worked on again.
    await store.putProgress(early, { step: 'household' });
    expect(await store.lastPlace()).toEqual(elsewhere);
  });

  it('is the sub-community of the last household that gave one', async () => {
    const { store } = await openStoreOn(new PhoneFolder());
    expect(await store.lastSubCommunity()).toBeNull();
    for (const subCommunity of ['sc04', 'sc19']) {
      const { draftId, final } = await fillIn(store, household);
      const answers = { ...final.answers, sub_community: subCommunity };
      await store.save(draftId, { ...final, answers });
      expect(await store.lastSubCommunity()).toBe(subCommunity);
    }
    await saveAny(store);
    expect(await store.lastSubCommunity()).toBe('sc19');
  });
});

describe('a fault during Save', () => {
  /** The steps of one Save, up to the one that is the member's commit, and those after it. */
  async function stepsOfSave() {
    const phone = new PhoneFolder();
    const { store } = await openStoreOn(phone);
    const { draftId, final } = await fillIn(store, household);
    const steps: string[] = [];
    phone.fault = (step) => void steps.push(step);
    await store.save(draftId, final);
    return steps;
  }
  const isWhole = async (store: RecordStore, draftId: string) => {
    const [record, draft, revision] = [
      await store.getRecord(draftId),
      await store.getDraft(draftId),
      await store.readRevision(draftId, 1),
    ];
    expect(revision === null).toBe(record === null);
    expect(draft === null).toBe(record !== null);
    expect((await store.verifyAllHashes()).wrong).toEqual([]);
    return record !== null;
  };

  it.each([
    ['the app is killed', null],
    ['the storage fails', 10],
    ['the phone is full', 13],
  ])(
    'leaves the record or the draft, whichever step is the last before %s',
    async (_what, code) => {
      const steps = await stepsOfSave();
      const commit = steps.indexOf(`${currentName(ANNA)}: COMMIT`);
      expect(commit).toBeGreaterThan(8);
      for (let at = 0; at < steps.length; at += 1) {
        const phone = new PhoneFolder();
        const { store } = await openStoreOn(phone);
        const { draftId, final } = await fillIn(store, household);
        const draft = await store.getDraft(draftId);
        let step = -1;
        phone.fault = (now) => {
          step += 1;
          if (step !== at) return;
          expect(now).toBe(steps[at]);
          if (code === null) phone.kill();
          else failing(/./, code)(now);
        };
        const ended = await store.save(draftId, final).then(
          () => 'saved',
          (error: unknown) => (error instanceof RecordStoreError ? error.trouble : 'killed'),
        );
        phone.fault = () => undefined;
        const after = code === null ? await restarted(phone) : store;
        const isSaved = await isWhole(after, draftId);
        expect(isSaved).toBe(at > commit);
        if (!isSaved) expect(await after.getDraft(draftId)).toEqual(draft);
        if (code !== null) {
          const why = code === 13 ? 'storage_full' : 'storage_failed';
          expect(ended).toBe(isSaved ? 'saved' : why);
        }
        // Trying again gives the one record that there is, or makes it.
        await after.save(draftId, final);
        expect(await after.listRecords()).toHaveLength(1);
      }
    },
  );
});

describe('the reference', () => {
  const numbers = async (store: RecordStore) =>
    (await store.listRecords()).map(({ reference }) => Number(reference.slice(5))).reverse();

  it('never repeats when the app is killed between the reservation and Save', async () => {
    const phone = new PhoneFolder();
    let { store, index } = await openStoreOn(phone);
    for (let time = 0; time < 10; time += 1) await saveAny(store);
    expect(index.of(ANNA).refReservedTo).toBe(10);
    phone.fault = (step) => {
      if (step.includes('INSERT INTO record')) phone.kill();
    };
    await expect(saveAny(store)).rejects.toThrow();
    phone.fault = () => undefined;
    ({ store, index } = await openStoreOn(phone));
    expect(index.of(ANNA).refReservedTo).toBe(20);
    await saveAny(store);
    expect(await numbers(store)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  });

  it('goes on above what was reserved in a new file of the same member, with one gap', async () => {
    const phone = new PhoneFolder();
    let { store } = await openStoreOn(phone);
    for (let time = 0; time < 3; time += 1) await saveAny(store);
    expect(() => phone.kill()).toThrow(Killed);
    phone.keys.delete(`dbkey.${ANNA}`);
    // Killed once more, between the new file's first reservation and its first Save.
    ({ store } = await openStoreOn(phone));
    phone.fault = (step) => {
      if (step.includes('INSERT INTO record')) phone.kill();
    };
    await expect(saveAny(store)).rejects.toThrow();
    phone.fault = () => undefined;
    ({ store } = await openStoreOn(phone));
    await saveAny(store);
    await saveAny(store);
    // 4 to 10 were reserved for the first file and are the one gap.
    expect(await numbers(store)).toEqual([11, 12]);
  });
});

it('gives a second member an empty store, and leaves the first member alone', async () => {
  const phone = new PhoneFolder();
  const { store } = await openStoreOn(phone);
  const { draftId, final } = await fillIn(store, household);
  await store.save(draftId, final);
  expect(() => phone.kill()).toThrow(Killed);
  const ofAnna = () =>
    Object.entries(phone.look()).filter(([name]) => name.startsWith(currentName(ANNA)));
  const [files, key] = [ofAnna(), phone.keys.get(`dbkey.${ANNA}`)];
  expect(files).toHaveLength(2);

  const { store: ofBina, index } = await openStoreOn(phone, BINA);
  expect(await ofBina.listRecords()).toEqual([]);
  const filled = await fillIn(ofBina, another);
  await ofBina.save(filled.draftId, filled.final);
  expect(ofAnna()).toEqual(files);
  expect(phone.keys.get(`dbkey.${ANNA}`)).toBe(key);
  expect(index.of(ANNA).files).toMatchObject([{ waiting: 1 }]);
  expect(index.of(BINA).files).toMatchObject([{ waiting: 1 }]);
});

it('counts what waits again when the count outside the file is old', async () => {
  const phone = new PhoneFolder();
  const { store } = await openStoreOn(phone);
  const { draftId, final } = await fillIn(store, household);
  let committed = false;
  phone.fault = (step) => {
    if (committed) phone.kill();
    committed = step === `${currentName(ANNA)}: COMMIT`;
  };
  await store.save(draftId, final);
  phone.fault = () => undefined;
  const { index } = await phone.start();
  expect(index.of(ANNA).files).toMatchObject([{ waiting: 0 }]);
  const again = await openStoreOn(phone);
  expect(again.index.of(ANNA).files).toMatchObject([{ waiting: 1 }]);
});
