/** @jest-environment node */
import { ANNA as ANNAS_NUMBER, BELA as BINAS_NUMBER, Phone, sentCode, signedIn } from '@/dev/phone';
import type { Auth } from '@/services/auth/auth';
import { APP_FORM_ONLY } from '@/services/form-engine/definitions/store';
import { FakeForms, pageOf } from '@/services/form-engine/definitions/testing';
import type { RecordStore } from '@/services/record-store/store';
import { ANNA, BINA, finalOf, openStoreOn, PHONE, PLACE } from '@/services/record-store/testing';
import { currentName, keptName } from '@/storage/member-files';
import { STEPS } from '@/storage/migrations/steps';
import { failing } from '@/storage/node/phone';

import type { LocalStore, Protection } from './local-store';

const KEY = `dbkey.${ANNA}`;

async function start(phone: Phone) {
  const auth = phone.start();
  const store = phone.startStore(auth);
  const said: Protection[] = [];
  store.subscribe(() => said.push(store.state().protection));
  await store.check();
  return { auth, store, said };
}
async function signIn(phone: Phone, auth: Auth, member: string, more: object = {}) {
  phone.replies = [sentCode, signedIn(member, { device_id: PHONE.id, ...more })];
  await auth.requestCode(member === ANNA ? ANNAS_NUMBER : BINAS_NUMBER);
  await auth.verifyCode('123456');
}
/** Anna has signed in and saved this many households. */
async function phoneOfAnna(households = 1) {
  const phone = new Phone();
  const { auth, store } = await start(phone);
  await signIn(phone, auth, ANNA);
  for (let time = 0; time < households; time += 1) await saveOne(store);
  return { phone, auth, store };
}
function recordsOf(store: LocalStore): RecordStore {
  const records = store.records();
  if (records === null) throw new Error(`The gate says ${store.state().protection}.`);
  return records;
}
async function saveOne(store: LocalStore) {
  const records = recordsOf(store);
  const { recordId } = await records.createDraft(1, 'meeting');
  await records.putPlace(recordId, PLACE);
  return records.save(recordId, finalOf({}));
}
const references = async (store: LocalStore) =>
  (await recordsOf(store).listRecords()).map(({ reference }) => reference).reverse();

describe('a start', () => {
  it('opens for nobody without making a file, and makes one at the first sign-in', async () => {
    const phone = new Phone();
    const { auth, store, said } = await start(phone);
    expect(said).toEqual(['checking', 'open']);
    expect(store.records()).toBeNull();
    expect(Object.keys(phone.disk.look()).filter((name) => name.startsWith('member-'))).toEqual([]);
    expect([...phone.keys.keys()]).toEqual(['install.id']);

    await signIn(phone, auth, ANNA);
    expect(phone.keys.has(KEY)).toBe(true);
    expect((await saveOne(store)).reference).toBe('K7FM-0001');
    const { store: later } = await start(phone);
    expect(await references(later)).toEqual(['K7FM-0001']);
  });

  it('collects nothing without a cipher, and touches nothing', async () => {
    const { phone } = await phoneOfAnna();
    const before = phone.disk.look();
    phone.disk.hasCipher = false;
    const { store, auth } = await start(phone);
    expect(store.state()).toEqual({ protection: 'no_cipher', isBusy: false });
    expect(store.records()).toBeNull();
    // It is asked before anything else, also before who is signed in.
    expect(auth.state().stage).toBe('opening');
    expect(phone.disk.look()).toEqual(before);
  });

  it.each([
    ['the key store is silent of who is signed in', (phone: Phone) => (phone.silent = /./)],
    ["the key store is silent of the member's key", (phone: Phone) => (phone.silent = /^dbkey/)],
    ['the phone is full', ({ disk }: Phone) => (disk.fault = failing(/member-.*PRAGMA/, 13))],
    ['the storage fails', ({ disk }: Phone) => (disk.fault = failing(/open device-index/, 10))],
  ])('asks for a restart when %s, and opens when that has passed', async (_what, spoil) => {
    const { phone } = await phoneOfAnna();
    const files = Object.keys(phone.disk.look());
    const keys = new Map(phone.keys);
    spoil(phone);
    const { store, said } = await start(phone);
    expect(store.state()).toEqual({ protection: 'no_answer', isBusy: false });
    expect(store.records()).toBeNull();
    expect(Object.keys(phone.disk.look())).toEqual(files);
    expect(phone.keys).toEqual(keys);

    phone.silent = null;
    phone.disk.fault = () => undefined;
    said.length = 0;
    await Promise.all([store.check(), store.check()]);
    // The words stay where they are while it is tried again.
    expect(said).toEqual(['no_answer', 'open']);
    expect(await references(store)).toEqual(['K7FM-0001']);
  });

  it('tells once that a file was kept, and goes on above its references', async () => {
    const { phone } = await phoneOfAnna(2);
    phone.keys.delete(KEY);
    const { store } = await start(phone);
    expect(store.state().protection).toBe('set_aside');
    expect(store.records()).toBeNull();
    // Not read yet: it is told again.
    const { store: again } = await start(phone);
    expect(again.state().protection).toBe('set_aside');
    await again.carryOn();
    expect(again.state().protection).toBe('open');
    expect((await saveOne(again)).reference).toBe('K7FM-0011');
    expect(Object.keys(phone.disk.look())).toContain(keptName(ANNA, 1));
    const { store: later } = await start(phone);
    expect(later.state().protection).toBe('open');
  });

  it('counts the families of every file that was kept, and of no other file or member', async () => {
    const { phone } = await phoneOfAnna(2);
    // The key store loses the key, and later that of the new file too.
    for (const lost of [KEY, `${KEY}.2`]) {
      phone.keys.delete(lost);
      const { store } = await start(phone);
      await store.carryOn();
      await saveOne(store);
    }
    const { auth, store } = await start(phone);
    // Two and one. The one that waits in the open file is asked of its own store.
    expect(await references(store)).toHaveLength(1);
    expect(store.keptWaiting()).toBe(3);
    await signIn(phone, auth, BINA);
    expect(store.keptWaiting()).toBe(0);
  });

  it('leaves a file of a newer app alone', async () => {
    const { phone } = await phoneOfAnna();
    const raw = await phone.disk.parts().storage.open(currentName(ANNA));
    await raw.run(`PRAGMA key = "x'${phone.keys.get(KEY)}'"`);
    await raw.run('PRAGMA user_version = 99');
    await raw.close();
    const before = phone.disk.look()[currentName(ANNA)];
    const { store } = await start(phone);
    expect(store.state().protection).toBe('newer');
    expect(store.records()).toBeNull();
    expect(phone.disk.look()[currentName(ANNA)]).toBe(before);
  });
});

describe('a sign-in', () => {
  it('is not refused when the file does not open: the gate says so', async () => {
    const phone = new Phone();
    const { auth, store } = await start(phone);
    phone.silent = /^dbkey/;
    await signIn(phone, auth, ANNA);
    expect(auth.state().memberId).toBe(ANNA);
    expect(store.state().protection).toBe('no_answer');
    // Who is signed in is known by now, and is not asked for again.
    phone.silent = /^member/;
    await store.check();
    expect((await saveOne(store)).reference).toBe('K7FM-0001');
  });

  it('gives a second member their own households, and the first member theirs again', async () => {
    const { phone, auth, store } = await phoneOfAnna(3);
    await signIn(phone, auth, BINA, { device_code: 'M2QX' });
    expect(await references(store)).toEqual([]);
    expect((await saveOne(store)).reference).toBe('M2QX-0001');
    await signIn(phone, auth, ANNA);
    expect(await references(store)).toEqual(['K7FM-0001', 'K7FM-0002', 'K7FM-0003']);
  });

  it("leaves every draft in its member's own file, out of reach of anybody else", async () => {
    const { phone, auth, store } = await phoneOfAnna();
    const { recordId } = await recordsOf(store).createDraft(1, 'meeting');
    await recordsOf(store).putAnswer(recordId, null, 'mobile', '0123456789');
    const drafts = await recordsOf(store).listDrafts();
    await signIn(phone, auth, BINA, { device_code: 'M2QX' });
    expect(await recordsOf(store).listDrafts()).toEqual([]);
    await recordsOf(store).discardDraft(recordId);
    await recordsOf(store).decline(recordId, PLACE.village_id);
    expect(await recordsOf(store).declinedTally()).toEqual([]);
    await signIn(phone, auth, ANNA);
    expect(await recordsOf(store).listDrafts()).toEqual(drafts);
    const { store: later } = await start(phone);
    expect(await recordsOf(later).listDrafts()).toEqual(drafts);
  });

  it('changes no store until the new member is in', async () => {
    const { phone, auth, store } = await phoneOfAnna();
    phone.silent = /^member\.current$/;
    await expect(signIn(phone, auth, BINA)).rejects.toThrow();
    phone.replies = [sentCode];
    await auth.requestCode(BINAS_NUMBER);
    expect(auth.state().memberId).toBe(ANNA);
    expect(await references(store)).toEqual(['K7FM-0001']);
    phone.silent = null;
    phone.replies = [signedIn(BINA, { device_id: PHONE.id })];
    await auth.verifyCode('123456');
    expect(await references(store)).toEqual([]);
  });

  it('of the same member keeps the open file, and takes up a new name of the phone', async () => {
    const { phone, auth, store } = await phoneOfAnna();
    const opened: string[] = [];
    phone.disk.fault = (step) => void (/^open (member|device)-/.test(step) && opened.push(step));
    await signIn(phone, auth, ANNA, { device_id: BINA, device_code: 'M2QX' });
    expect(opened).toEqual([]);
    expect((await saveOne(store)).reference).toBe('M2QX-0002');
  });
});

describe('the versions of the form', () => {
  const heldIn = (store: LocalStore) => ({
    versions: store
      .forms()
      .versions()
      .map(({ versionNo }) => versionNo),
    marker: store.forms().marker(),
  });
  const OF_THE_APP = { versions: [1], marker: 0 };

  it('are those in the file of who is signed in, and the one of the app for nobody', async () => {
    const phone = new Phone();
    const { auth, store } = await start(phone);
    expect(store.forms()).toBe(APP_FORM_ONLY);
    await signIn(phone, auth, ANNA);
    expect(heldIn(store)).toEqual(OF_THE_APP);
    const server = new FakeForms();
    server.load(2);
    server.testers.add(ANNA);
    await store.forms().apply(pageOf(server, ANNA, 0), 0);
    const annas = { versions: [1, 2], marker: 3 };
    expect(heldIn(store)).toEqual(annas);

    await signIn(phone, auth, BINA);
    expect(heldIn(store)).toEqual(OF_THE_APP);
    await signIn(phone, auth, ANNA);
    expect(heldIn(store)).toEqual(annas);
    // The same member again, whose file stays open.
    await signIn(phone, auth, ANNA);
    expect(heldIn(store)).toEqual(annas);
    expect(heldIn((await start(phone)).store)).toEqual(annas);
  });

  it.each([
    ['have no place', /CREATE TABLE form_definition/],
    ['cannot be read', /FROM form_state/],
  ])('that %s keep nobody from collecting', async (_what, step) => {
    const phone = new Phone();
    const older = await openStoreOn(phone.disk, ANNA, STEPS.slice(0, 2));
    await older.member.database.close();
    const { auth, store } = await start(phone);
    phone.disk.fault = failing(step);
    await signIn(phone, auth, ANNA);
    expect(store.state().protection).toBe('open');
    expect(store.forms()).toBe(APP_FORM_ONLY);
    expect((await saveOne(store)).reference).toBe('K7FM-0001');

    phone.disk.fault = () => undefined;
    const { store: later } = await start(phone);
    expect(later.forms().canKeep).toBe(true);
    expect(await references(later)).toEqual(['K7FM-0001']);
  });
});

describe('the villages that were chosen before', () => {
  const recentIn = (store: LocalStore) => store.recentPlaces().inTaluk(PLACE.taluk_id);

  it('are those in the file of who is signed in, and none for nobody', async () => {
    const phone = new Phone();
    const { auth, store } = await start(phone);
    await store.recentPlaces().note(PLACE);
    expect(await recentIn(store)).toEqual([]);
    await signIn(phone, auth, ANNA);
    await store.recentPlaces().note(PLACE);
    expect(await recentIn(store)).toEqual([PLACE.village_id]);
    await signIn(phone, auth, BINA);
    expect(await recentIn(store)).toEqual([]);
    await signIn(phone, auth, ANNA);
    expect(await recentIn(store)).toEqual([PLACE.village_id]);
    expect(await recentIn((await start(phone)).store)).toEqual([PLACE.village_id]);
  });

  it('that have no table keep nobody from collecting', async () => {
    const phone = new Phone();
    const older = await openStoreOn(phone.disk, ANNA, STEPS.slice(0, 4));
    await older.member.database.close();
    const { auth, store } = await start(phone);
    phone.disk.fault = failing(/CREATE TABLE place_recent/);
    await signIn(phone, auth, ANNA);
    await store.recentPlaces().note(PLACE);
    expect(await recentIn(store)).toEqual([]);
    expect((await saveOne(store)).reference).toBe('K7FM-0001');
  });
});
