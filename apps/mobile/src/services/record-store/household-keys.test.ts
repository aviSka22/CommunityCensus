/** @jest-environment node */
import { comparisonKey } from '@/services/text/comparison-key';
import { STEPS, STRUCTURE_VERSION } from '@/storage/migrations/steps';
import { nodeSha256 } from '@/storage/node';
import { failing, PhoneFolder } from '@/storage/node/phone';

import { hashOf } from './hash';
import {
  ANNA,
  BINA,
  chance,
  copyAsChange,
  fillIn,
  finalOf,
  foundIn,
  killedAtEachStep,
  NOW,
  openStoreOn,
  PLACE,
  rowsIn,
  saveChange,
  saveOne,
  syntheticHouseholds,
} from './testing';
import type { Answer, RecordContent } from './types';

type Opened = Awaited<ReturnType<typeof openStoreOn>>;
/** Every look at this clock is a second later, so nothing is as old as what was written after it. */
function openWithTime(phone: PhoneFolder): Promise<Opened> {
  let second = 0;
  const now = () => new Date(NOW.getTime() + (second += 1) * 1000);
  return openStoreOn(phone, ANNA, STEPS, { now });
}
const [first, second, third] = syntheticHouseholds(3, 13);
if (first === undefined || second === undefined || third === undefined) {
  throw new Error('No households were made.');
}
const headOf = (household: typeof first) => household.members[0]?.name_kn ?? '';
const NOTHING_KNOWN = { mobile: null, head_key: null, head_name: null };

/** What the table must hold, worked out anew from what the records and the drafts say. */
async function sayingTheSame({ store }: Opened) {
  const keysOf = (name: Answer | undefined, mobile: Answer | undefined) => {
    const isWhole = typeof mobile === 'string' && /^\d{10}$/.test(mobile);
    const saved = typeof name === 'string' ? name.trim().normalize('NFC') : '';
    return {
      ...NOTHING_KNOWN,
      ...(isWhole ? { mobile } : {}),
      ...(saved === '' ? {} : { head_name: saved, head_key: comparisonKey(saved) }),
    };
  };
  const rows: object[] = [];
  for (const { id, latestRev, villageId, lastSavedAt } of await store.listRecords()) {
    const revision = await store.readRevision(id, latestRev);
    const { answers } = JSON.parse(new TextDecoder().decode(revision?.bytes)) as RecordContent;
    rows.push({
      ...{ record_id: id, kind: 'record', village_id: villageId, saved_at: lastSavedAt },
      ...keysOf(answers['head_name'], answers['mobile']),
    });
  }
  for (const draft of await store.listDrafts()) {
    const { recordId, baseRev, place, createdAt, answers, persons } = draft;
    // While a saved household is changed it stands under what its record says (S16).
    if (baseRev > 0) continue;
    const head = persons.find((person) => person.answers['relation'] === 'head');
    const keys = keysOf(head?.answers['name'] ?? answers['head_name'], answers['mobile']);
    if (keys.mobile === null && keys.head_key === null) continue;
    rows.push({
      ...{ record_id: recordId, kind: 'draft', village_id: place?.village_id ?? null },
      ...{ saved_at: createdAt, ...keys },
    });
  }
  return new Set(rows.map((row) => sorted(row)));
}
const sorted = (row: object) => JSON.stringify(Object.entries(row).sort());
const standing = async ({ member }: Opened) =>
  new Set((await rowsIn(member, 'household_key')).map((row) => sorted(row)));
async function isInStep(opened: Opened) {
  expect(await standing(opened)).toEqual(await sayingTheSame(opened));
}

describe('what households are compared by', () => {
  it.each([1, 2, 3, 4, 5])(
    'says what the drafts and the records say after every act (walk %i)',
    async (seed) => {
      const pick = chance(seed);
      const opened = await openWithTime(new PhoneFolder());
      const { store } = opened;
      const NAMES = [
        headOf(first),
        ` ${headOf(second)} `,
        'K. R. Rama',
        'ರಮ\u0cc6\u0cd5ಶ',
        '',
        null,
      ];
      const MOBILES = [first.mobile, second.mobile, '01234567', '', null];
      const KEPT = { trouble: 'has_saved_revision' };
      const isChange = async (id: string) =>
        (await store.listRecords()).some((one) => one.id === id);
      const ACTS = {
        begin: async () => void (await store.createDraft(1, 'meeting')),
        name: (id: string) => store.putAnswer(id, null, 'head_name', pick(NAMES)),
        mobile: (id: string) => store.putAnswer(id, null, 'mobile', pick(MOBILES)),
        place: (id: string) => store.putPlace(id, pick([PLACE, null])),
        async head(id: string) {
          const person = await store.addPerson(id);
          await store.putAnswer(id, person, 'relation', 'head');
          await store.putAnswer(id, person, 'name', pick(NAMES));
        },
        async remove(id: string) {
          const [person] = (await store.getDraft(id))?.persons ?? [];
          if (person !== undefined) await store.removePerson(id, person.id);
        },
        async save(id: string) {
          await store.putPlace(id, PLACE);
          const draft = await store.getDraft(id);
          const persons = (draft?.persons ?? []).map((one) => [one.id, one.answers]);
          const said = { head_name: headOf(third), mobile: pick([first.mobile, null]) };
          await store.save(id, finalOf(said, Object.fromEntries(persons)));
        },
        /** One that was saved is opened again (S16), and has one way out of its own beside Save. */
        async change() {
          const open = (await store.listDrafts()).map(({ recordId }) => recordId);
          const saved = (await store.listRecords()).filter(({ id }) => !open.includes(id));
          if (saved.length > 0) await store.openChangeDraft(pick(saved).id);
        },
        async discard(id: string) {
          if (!(await isChange(id))) return store.discardDraft(id);
          await expect(store.discardDraft(id)).rejects.toMatchObject(KEPT);
          return store.discardChangeDraft(id);
        },
        async decline(id: string) {
          const declined = store.decline(id, PLACE.village_id);
          await ((await isChange(id)) ? expect(declined).rejects.toMatchObject(KEPT) : declined);
        },
        empty: async (id: string) => void (await store.eraseEmptyDraft(id)),
      };
      const done = new Set<string>();
      for (let step = 0; step < 400; step += 1) {
        const drafts = await store.listDrafts();
        const act =
          drafts.length === 0 ? 'begin' : pick(Object.keys(ACTS) as (keyof typeof ACTS)[]);
        const on = drafts.length === 0 ? null : pick(drafts);
        await ACTS[act](on?.recordId ?? '');
        done.add((on?.baseRev ?? 0) > 0 ? `${act} in a change` : act);
        await isInStep(opened);
      }
      const ofChanges = ['name', 'mobile', 'place', 'save', 'discard', 'decline'];
      expect([...done]).toEqual(
        expect.arrayContaining([
          ...Object.keys(ACTS),
          ...ofChanges.map((act) => `${act} in a change`),
        ]),
      );
    },
  );

  const ENDED: Readonly<Record<string, (opened: Opened, draftId: string) => Promise<unknown>>> = {
    'the name is typed': ({ store }, id) => store.putAnswer(id, null, 'head_name', 'ರಮೇಶ'),
    'the number is taken away': ({ store }, id) => store.putAnswer(id, null, 'mobile', null),
    'the household is saved': ({ store }, id) =>
      store.save(id, finalOf({ head_name: headOf(second), mobile: second.mobile })),
    'the family declines': ({ store }, id) => store.decline(id, PLACE.village_id),
    'the form is discarded': ({ store }, id) => store.discardDraft(id),
  };
  it.each(Object.entries(ENDED))(
    'is in step wherever the app is ended while %s, without being made anew',
    async (_what, act) => {
      const phone = new PhoneFolder();
      const { store, member } = await openStoreOn(phone);
      await saveOne(store, first);
      await fillIn(store, third);
      const { recordId } = await store.createDraft(1, 'meeting');
      await store.putPlace(recordId, PLACE);
      await store.putAnswer(recordId, null, 'head_name', headOf(second));
      await store.putAnswer(recordId, null, 'mobile', second.mobile);
      await member.database.close();
      const kills = await killedAtEachStep(
        phone,
        openStoreOn,
        (opened) => act(opened, recordId),
        async (one) => isInStep(await openStoreOn(one)),
      );
      expect(kills).toBeGreaterThan(4);
    },
  );

  it('leaves no word of a family that is gone among those of hundreds of others', async () => {
    const phone = new PhoneFolder();
    const { store } = await openStoreOn(phone);
    const { recordId } = await store.createDraft(1, 'meeting');
    const typed = ['ಹೋಗುವ ಮನೆಯವರು', 'ಹೋಗುವ ಮನೆಯವರು ಎಸ್', 'ಹೋಗುವ ಮನೆಯವರು ಎಸ್ ಕೆ'];
    const numbers = ['0123456781', '0123456782', '0123456783'];
    // Between two letters of this one, others are saved, whose keys come to lie around it.
    for (const [at, household] of syntheticHouseholds(300, 21).entries()) {
      if (at % 100 === 50) {
        await store.putAnswer(recordId, null, 'head_name', typed[(at - 50) / 100] ?? null);
        await store.putAnswer(recordId, null, 'mobile', numbers[(at - 50) / 100] ?? null);
      }
      const { recordId: other } = await store.createDraft(1, 'meeting');
      await store.putPlace(other, PLACE);
      await store.save(other, finalOf({ head_name: headOf(household), mobile: household.mobile }));
    }
    const words = [recordId, ...typed, ...numbers];
    expect(foundIn(phone, words).length).toBeGreaterThan(3);
    await store.discardDraft(recordId);
    expect(foundIn(phone, words)).toEqual([]);
  });
});

describe('a phone that had households before it had a place for their keys', () => {
  /** Two that are saved, one of them with bytes that say nothing, and two that are unfinished. */
  const phoneBefore = async () => {
    const phone = new PhoneFolder();
    const { store, member } = await openStoreOn(phone, ANNA, STEPS.slice(0, 5));
    const { recordId } = await saveOne(store, first);
    const { recordId: silent } = await saveOne(store, second);
    await fillIn(store, third);
    await store.createDraft(1, 'meeting');
    await member.database.close();
    return { phone, recordId, silent };
  };

  it('has them at the first start of this app, and asks once', async () => {
    const { phone } = await phoneBefore();
    const opened = await openStoreOn(phone);
    await isInStep(opened);
    expect(await rowsIn(opened.member, 'household_key')).toHaveLength(3);
    await opened.member.database.write((to) => to.run('DELETE FROM household_key'));
    expect(await standing(await openStoreOn(phone))).toEqual(new Set());
  });

  it('has them all wherever the app was ended in that start, and asks for every rule', async () => {
    const { phone } = await phoneBefore();
    const { member } = await openStoreOn(phone, ANNA, STEPS.slice(0, 5));
    await member.database.write((to) => to.run('UPDATE form_state SET marker = 41'));
    await member.database.close();
    const kills = await killedAtEachStep(
      phone,
      (one) => Promise.resolve(one),
      (one) => openStoreOn(one),
      async (one) => {
        const opened = await openStoreOn(one);
        expect(opened.member.structure).toBe(STRUCTURE_VERSION);
        await isInStep(opened);
        expect((await standing(opened)).size).toBe(3);
        expect(await rowsIn(opened.member, 'form_state')).toMatchObject([{ marker: 0 }]);
        await opened.member.database.close();
      },
    );
    expect(kills).toBeGreaterThan(30);
  });

  it('has the name of one whose bytes say nothing', async () => {
    const { phone, silent } = await phoneBefore();
    const { member } = await openStoreOn(phone, ANNA, STEPS.slice(0, 5));
    // Bytes that are what was saved, and no household that this app can read.
    const bytes = new TextEncoder().encode('{');
    const hash = await hashOf(nodeSha256, bytes);
    await member.database.write(async (to) => {
      const triggers = await to.all<{ name: string; sql: string }>(
        `SELECT name, sql FROM sqlite_master WHERE type = 'trigger' AND tbl_name = 'revision'`,
      );
      for (const { name } of triggers) await to.run(`DROP TRIGGER ${name}`);
      await to.run(
        'UPDATE revision SET bytes = ?, hash = ? WHERE record_id = ?',
        bytes,
        hash,
        silent,
      );
      for (const { sql } of triggers) await to.run(sql);
    });
    await member.database.close();
    const rows = await rowsIn((await openStoreOn(phone)).member, 'household_key');
    expect(rows.find((row) => row['record_id'] === silent)).toMatchObject({
      ...{ mobile: null, head_name: headOf(second), head_key: comparisonKey(headOf(second)) },
    });
    expect(rows).toHaveLength(3);
  });

  it('has the number that a household was saved with last', async () => {
    const { phone, recordId } = await phoneBefore();
    const { member } = await openStoreOn(phone, ANNA, STEPS.slice(0, 5));
    // This revision says nothing of a number any more.
    await saveChange(member, recordId);
    await member.database.close();
    const rows = await rowsIn((await openStoreOn(phone)).member, 'household_key');
    const row = rows.find((one) => one['record_id'] === recordId);
    expect(row).toMatchObject({ mobile: null, head_name: headOf(first) });
  });

  it('opens where they cannot be made, and makes them at the next start', async () => {
    const { phone } = await phoneBefore();
    phone.fault = failing(/INSERT INTO household_key/);
    const opened = await openStoreOn(phone);
    phone.fault = () => undefined;
    expect(opened.member.structure).toBeGreaterThan(5);
    expect(await standing(opened)).toEqual(new Set());
    // What is given meanwhile is there, and is not there twice afterwards.
    await fillIn(opened.store, second);
    expect((await standing(opened)).size).toBe(1);
    await opened.member.database.close();
    const later = await openStoreOn(phone);
    await isInStep(later);
    expect((await standing(later)).size).toBe(4);
  });

  it('warns of nobody while its file could not be changed, and collects all the same', async () => {
    const { phone, recordId } = await phoneBefore();
    phone.fault = failing(/CREATE TABLE location_rule/);
    const { store, member } = await openStoreOn(phone);
    phone.fault = () => undefined;
    expect(member.structure).toBe(5);
    const { draftId, final } = await fillIn(store, first);
    const draft = await store.getDraft(draftId);
    expect(await store.phoneMatches(draft!)).toEqual([]);
    await store.save(draftId, final);
    await member.database.close();
    const later = await openStoreOn(phone);
    await isInStep(later);
    const { draftId: again } = await fillIn(later.store, first);
    const found = await later.store.phoneMatches((await later.store.getDraft(again))!);
    expect(found.map((match) => match.recordId).sort()).toEqual([draftId, recordId].sort());
  });
});

describe('another household of this phone', () => {
  /** A draft that says this, and nothing else. */
  async function saying({ store }: Opened, said: { name?: string; mobile?: string }) {
    const { recordId } = await store.createDraft(1, 'meeting');
    await store.putPlace(recordId, PLACE);
    if (said.name !== undefined) await store.putAnswer(recordId, null, 'head_name', said.name);
    if (said.mobile !== undefined) await store.putAnswer(recordId, null, 'mobile', said.mobile);
    return (await store.getDraft(recordId))!;
  }
  const NONE = '0000000000';

  it('is found by its number, however it was typed, saved or unfinished', async () => {
    const opened = await openStoreOn(new PhoneFolder());
    const { store } = opened;
    const saved = await saveOne(store, first);
    const draft = await saying(opened, { mobile: '೦೧೨೩೪೫೬೭೮೯' });
    const [byNumber, ...others] = await store.phoneMatches(
      await saying(opened, { mobile: first.mobile }),
    );
    expect(others).toEqual([]);
    expect(byNumber).toEqual({
      ...{ recordId: saved.recordId, kind: 'record', because: 'mobile' },
      ...{ headName: headOf(first), mobile: first.mobile, villageId: PLACE.village_id },
      ...{ reference: saved.reference, savedAt: saved.savedAt },
    });
    expect(await store.phoneMatches(await saying(opened, { mobile: '0123456789' }))).toEqual([
      {
        ...{ recordId: draft.recordId, kind: 'draft', because: 'mobile', headName: null },
        ...{ mobile: '0123456789', villageId: PLACE.village_id, reference: null },
        savedAt: draft.createdAt,
      },
    ]);
  });

  it.each([
    ['typed in parts', 'ರಮೇಶ', 'ರಮ\u0cc6\u0cd5ಶ'],
    ['with a joiner that nobody sees', 'ರಾಜ್\u200cಕುಮಾರ್', 'ರಾಜ್ಕುಮಾರ್'],
    ['in capitals, with a full stop', 'K.R. Ramesha', 'KR RAMESHA'],
    ['with spaces around it', 'ಮಂಜುನಾಥ', '  ಮಂಜುನಾಥ '],
  ])('is found by the name of its head %s', async (_how, held, typed) => {
    const opened = await openStoreOn(new PhoneFolder());
    const other = await saying(opened, { name: held });
    const [found, ...more] = await opened.store.phoneMatches(
      await saying(opened, { name: typed, mobile: NONE }),
    );
    expect(more).toEqual([]);
    expect(found).toMatchObject({ recordId: other.recordId, because: 'name', headName: held });
  });

  it('is not one that has another name and another number, nor one that says nothing yet', async () => {
    const opened = await openStoreOn(new PhoneFolder());
    const { store } = opened;
    await saveOne(store, first);
    for (const said of [{}, { name: '' }, { mobile: '09' }]) {
      await saying(opened, said);
      expect(await store.phoneMatches(await saying(opened, said))).toEqual([]);
    }
    const unlike = { name: headOf(second), mobile: second.mobile };
    expect(await store.phoneMatches(await saying(opened, unlike))).toEqual([]);
  });

  it('is never the household itself: not its own draft, and not its own record while it is changed', async () => {
    const opened = await openStoreOn(new PhoneFolder());
    const { store, member } = opened;
    const draft = await saying(opened, { name: headOf(first), mobile: first.mobile });
    expect(await store.phoneMatches(draft)).toEqual([]);
    const { recordId } = await saveOne(store, second);
    await copyAsChange(member, recordId);
    await store.putAnswer(recordId, null, 'mobile', second.mobile);
    await store.putAnswer(recordId, null, 'head_name', headOf(second));
    const change = (await store.getDraft(recordId))!;
    expect(change.baseRev).toBe(1);
    expect(await store.phoneMatches(change)).toEqual([]);
    // It is still found by another household as what its record says, and once.
    const rows = await rowsIn(member, 'household_key');
    expect(rows.filter((row) => row['record_id'] === recordId)).toEqual([
      expect.objectContaining({ kind: 'record', mobile: second.mobile }),
    ]);
  });

  it('comes in the order of how likely it is, and only the first three', async () => {
    const opened = await openWithTime(new PhoneFolder());
    const { store } = opened;
    const name = headOf(first);
    const elsewhere = { ...PLACE, village_id: '11111111-0000-5000-8000-000000000009' };
    // The oldest one has the number, and the newest is in another village.
    const number = await saying(opened, { name, mobile: first.mobile });
    await store.putPlace(number.recordId, elsewhere);
    const near = await saying(opened, { name });
    const nearer = await saying(opened, { name });
    const far = await saying(opened, { name });
    await store.putPlace(far.recordId, elsewhere);
    const found = await store.phoneMatches(await saying(opened, { name, mobile: first.mobile }));
    expect(found.map(({ recordId, because }) => [recordId, because])).toEqual([
      [number.recordId, 'mobile'],
      [nearer.recordId, 'name'],
      [near.recordId, 'name'],
    ]);
  });

  it('is never one of another member of this phone', async () => {
    const phone = new PhoneFolder();
    const annas = await openStoreOn(phone, ANNA);
    await saveOne(annas.store, first);
    await annas.member.database.close();
    const binas = await openStoreOn(phone, BINA);
    const same = { name: headOf(first), mobile: first.mobile };
    expect(await binas.store.phoneMatches(await saying(binas, same))).toEqual([]);
  });
});

/** The fixture `phone-with-200-households`: a family in ten has the number or the name of another. */
it('finds on a phone with 200 households whoever is alike, and nobody else', async () => {
  const { store } = await openStoreOn(new PhoneFolder());
  const families = syntheticHouseholds(200, 15).map(({ mobile, members }) => ({
    ...{ mobile, name: members[0]?.name_kn ?? '' },
  }));
  for (let at = 10; at < families.length; at += 10) {
    const [before, own] = [families[at - 1]!, families[at]!];
    if (at % 20 === 0) own.mobile = before.mobile;
    // As a keyboard may write the same name.
    else own.name = ` ${before.name.normalize('NFD')}\u200c`;
  }
  const ids: string[] = [];
  for (const { name, mobile } of families) {
    const { recordId } = await store.createDraft(1, 'meeting');
    await store.putPlace(recordId, PLACE);
    await store.save(recordId, finalOf({ head_name: name, mobile }));
    ids.push(recordId);
  }
  let pairs = 0;
  const keyOf = (name: string) => comparisonKey(name.trim());
  for (const [at, { name, mobile }] of families.entries()) {
    const alike = ids.filter((_, other) => {
      const { name: its, mobile: number } = families[other]!;
      return other !== at && (number === mobile || keyOf(its) === keyOf(name));
    });
    // As it is looked for while it is changed: it is there itself, and must not be found.
    const answers = { head_name: name, mobile };
    const itself = { recordId: ids[at]!, place: PLACE, answers, persons: [] };
    const found = await store.phoneMatches(itself);
    expect(found).toHaveLength(Math.min(3, alike.length));
    expect(alike).toEqual(expect.arrayContaining(found.map(({ recordId }) => recordId)));
    pairs += alike.length;
  }
  // Both of each pair, and those that have the same name by chance.
  expect(pairs).toBeGreaterThanOrEqual(2 * 19);
}, 60_000);

it('finds one of 2,000 households in less than 100 ms, and says how much room the keys take', async () => {
  const phone = new PhoneFolder();
  const opened = await openStoreOn(phone);
  const { store, member } = opened;
  const households = syntheticHouseholds(2000, 22);
  for (const { mobile, members } of households) {
    const { recordId } = await store.createDraft(1, 'meeting');
    await store.putPlace(recordId, PLACE);
    await store.save(recordId, finalOf({ head_name: members[0]?.name_kn ?? null, mobile }));
  }
  const { draftId } = await fillIn(store, households[1234]!);
  const draft = (await store.getDraft(draftId))!;
  const took: number[] = [];
  for (let turn = 0; turn < 50; turn += 1) {
    const from = performance.now();
    const found = await store.phoneMatches(draft);
    took.push(performance.now() - from);
    expect(found[0]).toMatchObject({ because: 'mobile', mobile: households[1234]?.mobile });
  }
  const longest = Math.max(...took);
  const [{ bytes = 0 } = {}] = await member.database.all<{ bytes: number }>(
    `SELECT sum(pgsize) AS bytes FROM dbstat WHERE name IN
       (SELECT name FROM sqlite_master WHERE tbl_name = 'household_key')`,
  );
  // eslint-disable-next-line no-console -- the measured value of the criterion
  console.info(`2,000 households: ${longest.toFixed(1)} ms at most, ${bytes} bytes of keys`);
  expect(longest).toBeLessThan(100);
  expect(bytes).toBeGreaterThan(0);
}, 120_000);
