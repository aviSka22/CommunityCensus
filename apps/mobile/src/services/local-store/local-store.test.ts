/** @jest-environment node */
import { ANNA as ANNAS_NUMBER, BELA as BINAS_NUMBER, Phone, sentCode, signedIn } from '@/dev/phone';
import type { Auth } from '@/services/auth/auth';
import { APP_FORM_ONLY } from '@/services/form-engine/definitions/store';
import { FakeForms, pageOf } from '@/services/form-engine/definitions/testing';
import type { RecordStore } from '@/services/record-store/store';
import { ANNA, BINA, finalOf, openStoreOn, PHONE, PLACE } from '@/services/record-store/testing';
import type { OtherFile } from '@/services/sync/other-members';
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

  it('counts for a member those of the others, in every file of theirs', async () => {
    const { phone } = await phoneOfAnna(2);
    // Two of hers are set aside with the file whose key was lost, and one stands in the new file.
    phone.keys.delete(KEY);
    const { auth, store } = await start(phone);
    await store.carryOn();
    await saveOne(store);
    expect(store.othersWaiting()).toBe(0);
    await signIn(phone, auth, BINA);
    expect(store.othersWaiting()).toBe(3);
    // Their own are none of them.
    await saveOne(store);
    expect(store.othersWaiting()).toBe(3);
    await signIn(phone, auth, ANNA);
    expect(store.othersWaiting()).toBe(1);
    expect((await start(phone)).store.othersWaiting()).toBe(1);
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

describe('a start that nobody sees', () => {
  it.each([
    ['is gone', (phone: Phone) => void phone.keys.delete(KEY)],
    ['cannot be read', (phone: Phone) => void (phone.silent = /^dbkey/)],
  ])('sets no file aside and asks for nothing where the key %s', async (_what, spoil) => {
    const { phone } = await phoneOfAnna(2);
    spoil(phone);
    phone.isSeen = false;
    const before = phone.disk.look();
    for (let time = 0; time < 3; time += 1) {
      const { store } = await start(phone);
      expect(store.state().protection).toBe('no_answer');
      expect(Object.keys(phone.disk.look())).toEqual(Object.keys(before));
    }
    // The one that a person sees is the first that counts, so it still asks for a restart.
    phone.isSeen = true;
    phone.silent = /^dbkey/;
    expect((await start(phone)).store.state().protection).toBe('no_answer');
    expect(Object.keys(phone.disk.look())).toEqual(Object.keys(before));
  });

  it('is looked at again when somebody opens the app, once, and only where it did not open', async () => {
    const { phone } = await phoneOfAnna(2);
    const key = phone.keys.get(KEY) ?? '';
    phone.keys.delete(KEY);
    phone.isSeen = false;
    const { store, said } = await start(phone);
    phone.isSeen = true;
    said.length = 0;
    await store.seen();
    expect(store.state().protection).toBe('set_aside');
    expect(said).toEqual(['no_answer', 'set_aside']);
    await store.seen();
    expect(said).toHaveLength(2);

    phone.keys.set(KEY, key);
    phone.isSeen = false;
    const opened = await start(phone);
    phone.isSeen = true;
    opened.said.length = 0;
    await opened.store.seen();
    expect(opened.said).toEqual([]);
  });

  it('waits for the look that is under way', async () => {
    const { phone } = await phoneOfAnna();
    phone.isSeen = false;
    const auth = phone.start();
    const store = phone.startStore(auth);
    const checking = store.check();
    phone.isSeen = true;
    await store.seen();
    expect(store.state()).toEqual({ protection: 'open', isBusy: false });
    await checking;
  });
});

describe('the files in which nobody is at work', () => {
  const listed = (store: LocalStore) =>
    store.others.list().map(({ memberId, fileNo, isKept, waiting }) => {
      const whose = memberId === ANNA ? "Anna's" : "Bina's";
      return `${whose} ${isKept ? 'kept ' : ''}${fileNo}, ${waiting} waiting`;
    });
  /** Bina is at work on this phone. Anna has left two households here. */
  async function phoneOfBoth() {
    const { phone, auth, store } = await phoneOfAnna(2);
    await signIn(phone, auth, BINA);
    await saveOne(store);
    return { phone, auth, store };
  }
  const lentFrom = async (store: LocalStore, file: OtherFile | undefined) => {
    const lent = file && (await store.others.open(file));
    if (!lent) throw new Error('It was not lent.');
    return lent;
  };

  it('are those of the other members, and never the one that is open', async () => {
    const { phone, auth, store } = await phoneOfAnna(2);
    expect(store.hasLooked()).toBe(true);
    expect(listed(store)).toEqual([]);
    await signIn(phone, auth, BINA);
    await saveOne(store);
    expect(listed(store)).toEqual(["Anna's 1, 2 waiting"]);
    await signIn(phone, auth, ANNA);
    expect(listed(store)).toEqual(["Bina's 1, 1 waiting"]);
  });

  it('are known only once the gate has looked, and then also where nobody is signed in', async () => {
    const { phone } = await phoneOfBoth();
    phone.keys.delete('member.current');
    const auth = phone.start();
    const store = phone.startStore(auth);
    expect([store.hasLooked(), listed(store)]).toEqual([false, []]);
    await store.check();
    expect(store.hasLooked()).toBe(true);
    expect(store.records()).toBeNull();
    expect(listed(store).sort()).toEqual(["Anna's 1, 2 waiting", "Bina's 1, 1 waiting"]);
  });

  it('are those of the others where the file of the member does not open', async () => {
    const { phone } = await phoneOfBoth();
    phone.silent = new RegExp(`^dbkey.${BINA}`);
    const { store: silent } = await start(phone);
    expect(silent.state().protection).toBe('no_answer');
    expect(listed(silent)).toEqual(["Anna's 1, 2 waiting"]);
    phone.silent = null;
    phone.keys.delete(`dbkey.${BINA}`);
    const { store: aside } = await start(phone);
    expect(aside.state().protection).toBe('set_aside');
    expect(listed(aside)).toEqual(["Anna's 1, 2 waiting"]);
    const { sending, close } = await lentFrom(aside, aside.others.list()[0]);
    expect(await sending.pick(20)).toHaveLength(2);
    await close();
  });

  it('are those of the member that were set aside and open again, and none that stays closed', async () => {
    const { phone } = await phoneOfAnna(2);
    const key = phone.keys.get(KEY) ?? '';
    phone.keys.delete(KEY);
    const { store } = await start(phone);
    await store.carryOn();
    expect(store.keptWaiting()).toBe(2);
    expect(listed(store)).toEqual([]);
    phone.keys.set(KEY, key);
    const { store: later } = await start(phone);
    expect(listed(later)).toEqual(["Anna's kept 1, 2 waiting"]);
    // Her own go with her other households, on whatever these go.
    phone.keys.delete(`upload.${ANNA}`);
    const { sending, close } = await lentFrom(later, later.others.list()[0]);
    expect(await sending.pick(20)).toHaveLength(2);
    await close();
    // While the file in use does not open they wait with it. On her credential they would be held,
    // though she is signed in.
    phone.silent = new RegExp(`^${KEY}\\.2`);
    const { store: silent } = await start(phone);
    expect(silent.state().protection).toBe('no_answer');
    expect(listed(silent)).toEqual([]);
  });

  it.each([
    ['holds no credential for its member', (phone: Phone) => phone.keys.delete(`upload.${ANNA}`)],
    ['cannot read it', (phone: Phone) => (phone.silent = /^upload/)],
  ])('stay closed where the phone %s: nothing could go from them', async (_what, spoil) => {
    const { phone, store } = await phoneOfBoth();
    spoil(phone);
    const steps: string[] = [];
    phone.disk.fault = (step) => void steps.push(step);
    const [file] = store.others.list();
    expect(await store.others.open(file!).catch(() => null)).toBeNull();
    // It looked for the credential at most, and at nothing else.
    expect(steps.filter((step) => step !== `key? upload.${ANNA}`)).toEqual([]);
  });

  it('go back to their member who signs in, with all that was sent from them', async () => {
    const { phone, auth, store } = await phoneOfBoth();
    const { sending, takenBack, close } = await lentFrom(store, store.others.list()[0]);
    const [one] = await sending.pick(1);
    const noted = sending.noteFailure([one!.recordId], { code: 'busy', countsAgainstIt: false });
    expect(takenBack.aborted).toBe(false);
    await signIn(phone, auth, ANNA);
    expect(takenBack.aborted).toBe(true);
    await noted;
    await close();
    expect(await recordsOf(store).countWaiting()).toBe(2);
    expect(listed(store)).toEqual(["Bina's 1, 1 waiting"]);
  });
});

describe('the word that a session is over', () => {
  const noted = async (store: LocalStore) =>
    (await recordsOf(store).sending.notes()).sending_on_credential;

  it('is kept over a start of the app, and gone after the next sign-in of that member alone', async () => {
    const { phone, store } = await phoneOfAnna();
    await recordsOf(store).sending.note({ sending_on_credential: 'session_expired' });
    const { auth, store: later } = await start(phone);
    expect(await noted(later)).toBe('session_expired');
    await signIn(phone, auth, BINA);
    expect(await noted(later)).toBeUndefined();
    await recordsOf(later).sending.note({ sending_on_credential: 'phone_lost' });
    await signIn(phone, auth, ANNA);
    expect(await noted(later)).toBeUndefined();
    phone.keys.set('member.current', phone.keys.get('member.current')!.replace(ANNA, BINA));
    expect(await noted((await start(phone)).store)).toBe('phone_lost');
  });

  it('holds no sign-in back where it cannot be taken away', async () => {
    const { phone, auth, store } = await phoneOfAnna();
    await recordsOf(store).sending.note({ sending_on_credential: 'session_expired' });
    phone.disk.fault = failing(/INSERT INTO phone_status/);
    await signIn(phone, auth, ANNA);
    phone.disk.fault = () => undefined;
    expect(store.state().protection).toBe('open');
    expect(await noted(store)).toBe('session_expired');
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
