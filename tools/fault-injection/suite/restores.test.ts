/**
 * The server is put back to an earlier day, and no household that a phone holds is lost (S17; Part 8
 * of the master plan, "The database is restored to an earlier point").
 *
 * One server and its phones go through five restores of three nightly copies, and each test begins
 * where the one before it ended: after one that fails, the next ones say little.
 *
 * What the app makes of a marker and of a receipt from before a restore comes with the trim (package
 * 17-T). What stands here is what a phone hears, all of it signed, and what it sends again.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import type { Receipt } from '@/services/record-store/types';
import { trustedKeys } from '@/services/sync/keys';
import { createSender } from '@/services/sync/sender';
import { PhoneFolder } from '@/storage/node/phone';

import { checkIn, covered } from '../runner/check-in';
import {
  inDatabase,
  inside,
  lookForMarker,
  nightlyCopy,
  raiseEpoch,
  reconcile,
  recordRestore,
  refusalToRaise,
  reopen,
  restoreFrom,
  shut,
  undoRestores,
  type Copy,
  type Raised,
} from '../runner/copies';
import { seededHouseholds } from '../runner/households';
import { answersIn, TestPhone } from '../runner/phone';
import { register } from '../runner/register';

let seed = 1700;
/** A phone saves so many more, and the server has them all. */
async function sendMore(phone: TestPhone, count: number): Promise<void> {
  await phone.save(seededHouseholds((seed += 1), count));
  await phone.sendsTheRest({ received: count });
}
async function phoneWith(count: number): Promise<TestPhone> {
  const phone = await TestPhone.with([]);
  await sendMore(phone, count);
  return phone;
}

/** As the runbook has it: nothing is written between the restore and the new epoch. */
async function restoredTo(copy: Copy): Promise<Raised> {
  restoreFrom(copy);
  const raised = raiseEpoch(recordRestore(copy));
  await reopen();
  return raised;
}

/** The phone hears of these epochs, the oldest first, and so many of its households go again. */
async function hears(phone: TestPhone, epochs: readonly number[], count: number): Promise<void> {
  const { began, again } = await checkIn(phone);
  assert.deepEqual({ began, again }, { began: epochs, again: count });
}
/** Then it sends exactly those, and nothing of what it holds is missing on the server. */
async function hearsAndSends(phone: TestPhone, epochs: readonly number[], count: number) {
  await hears(phone, epochs, count);
  await phone.sendsTheRest({ received: count });
}

const receiptsOf = async (phone: TestPhone) =>
  (await phone.records()).flatMap(({ receipt }) => (receipt === null ? [] : [receipt]));
/** Those for what came after this copy, or after another one that ended there. */
const receiptsAfter = async (phone: TestPhone, { highest_ledger_no: last }: Copy) =>
  (await receiptsOf(phone)).filter(({ ledger_no: number }) => number > last);

const markersEver = () => inDatabase('SELECT count(*) FROM secured_marker');

/** One phone each, by what happens to it. */
let sent: TestPhone;
let unanswered: TestPhone;
let shared: TestPhone;
let away: TestPhone;
let between: TestPhone;
let joined: readonly [TestPhone, TestPhone];
/** The copies, by the entry with which they end. The second and the third are of one epoch. */
let first: Copy;
let second: Copy;
let third: Copy;

test('secured-by-the-copy', async () => {
  sent = await phoneWith(200);
  unanswered = await TestPhone.with(seededHouseholds(1690, 5));
  await unanswered.serverFails({ name: 'drop_reply_after_commit', count: 1 });
  assert.equal((await unanswered.sync()).ending, 'failed');
  await unanswered.mustHold({ saved: 5, onServer: 5 });
  shared = await phoneWith(5);
  away = await phoneWith(3);
  between = await phoneWith(1);
  assert.equal(reconcile().result, 'balanced');
  first = nightlyCopy();
  assert.equal(await lookForMarker(), null);

  // Nobody has a copy of what comes now.
  await sendMore(sent, 100);
  await sendMore(shared, 5);
  await sendMore(away, 2);
  joined = [await phoneWith(5), await phoneWith(5)];
  for (const phone of joined) await phone.save(seededHouseholds((seed += 1), 5));

  const { answer } = await checkIn(sent);
  const { secured_up_to: upTo, ledger_epoch: epoch } = answer.secured ?? {};
  assert.deepEqual({ upTo, epoch }, { upTo: first.highest_ledger_no, epoch: 1 });
  assert.equal(await covered(sent), 200);
});

/** The first restore is one that nobody has noticed. */
test('held-before-trim', async () => {
  const [oldest, ...others] = await receiptsOf(sent);
  const lost = others.slice(-2);
  assert.ok(oldest && lost.length === 2);
  restoreFrom(first);
  const markers = markersEver();
  await reopen();
  for (const newest of lost) {
    const { answer, again } = await checkIn(sent, { due: [oldest, newest] });
    const held = answer.held?.records.map(({ record_id: id }) => id);
    assert.deepEqual({ held, again }, { held: [oldest.record_id], again: 1 });
  }
  const written = "SELECT count(*) FROM audit_event WHERE action = 'ledger.behind_phone'";
  assert.equal(inDatabase(written), '1');
  // They get numbers that the server has given before, to other households.
  assert.deepEqual((await sent.sync()).answers, { received: 2 });
  // The copy of the next night is one of a server that has lost what phones rely on.
  nightlyCopy();
  await lookForMarker();
  assert.equal(markersEver(), markers);
  assert.equal((await checkIn(sent)).answer.secured ?? null, null);
});

test('floor-is-head', async () => {
  shut();
  assert.match(refusalToRaise(recordRestore(first)), /receipts above the last entry/);
  const { ledger_epoch: epoch, floor } = await restoredTo(first);
  assert.deepEqual({ epoch, floor }, { epoch: 2, floor: first.highest_ledger_no });
});

test('restore-and-resend', async () => {
  await hearsAndSends(sent, [2], 100);
  await checkIn(sent);
  assert.equal(reconcile().result, 'balanced');
});

test('reply-lost-then-restore', async () => {
  await hears(unanswered, [2], 0);
  assert.deepEqual((await unanswered.sync()).answers, { already_held: 5 });
  // The server has them since before the restore, and gives the receipts that it gave then.
  const said = answersIn(unanswered.exchanges.slice(-1)).flatMap(({ receipt }) => receipt ?? []);
  assert.equal(said.length, 5);
  assert.ok(said.every((one) => one.ledger_epoch === 1));
  assert.ok(said.every((one) => one.ledger_no <= first.highest_ledger_no));
});

test('restore-shared-phone', async () => {
  // Somebody else has signed in on this phone since, so all of it goes on the credential.
  const { began, again } = await checkIn(shared, { way: 'credential' });
  assert.deepEqual({ began, again }, { began: [2], again: 5 });
  const { store, transport, memberId } = shared.app;
  const sender = createSender({
    recordsOf: () => store,
    transport: { send: (whose, _way, items) => transport.send(whose, 'credential', items) },
    keys: trustedKeys(shared.trusts),
  });
  const { ending, held } = (await sender.runOnce(memberId)) ?? {};
  assert.deepEqual({ ending, held }, { ending: 'all_sent', held: 5 });
  await shared.mustHold({ received: 5, held: 5, onServer: 10 });
});

test('joined-after-copy', async (t) => {
  await t.test('on the same phone', () => joinsAgain(joined[0]));
  await t.test('on a new phone first', () => joinsAgain(joined[1], { isElsewhereFirst: true }));
});

test('the marker of the new epoch', async () => {
  second = nightlyCopy();
  assert.equal(await lookForMarker(), null);
  const { answer } = await checkIn(unanswered);
  const { secured_up_to: upTo, ledger_epoch: epoch } = answer.secured ?? {};
  assert.deepEqual({ upTo, epoch }, { upTo: second.highest_ledger_no, epoch: 2 });
  await checkIn(sent);
  assert.equal(await covered(sent), 300);
});

test('two-restores-offline', async () => {
  // Three households more, and a copy that has them. Their phone has no network from here on.
  await hears(between, [2], 0);
  await sendMore(between, 3);
  third = nightlyCopy();
  await sendMore(sent, 5);

  const above = await receiptsAfter(away, first);
  assert.equal(above.length, 2);
  assert.ok(above.every(({ ledger_no: number }) => number < second.highest_ledger_no));
  const { ledger_epoch: epoch, floor } = await restoredTo(second);
  assert.deepEqual({ epoch, floor }, { epoch: 3, floor: second.highest_ledger_no });
  // Below the floor of the second, and lost all the same.
  await hearsAndSends(away, [2, 3], 2);
});

test('same-copy-twice', async () => {
  await hearsAndSends(sent, [3], 5);
  const { ledger_epoch: epoch, floor } = await restoredTo(second);
  assert.deepEqual({ epoch, floor }, { epoch: 4, floor: second.highest_ledger_no });
  const known = 'SELECT array_agg(ledger_epoch ORDER BY ledger_epoch) FROM resend_instruction';
  assert.equal(inDatabase(known), '{2,3,4}');
  await hearsAndSends(sent, [4], 5);
  await hearsAndSends(away, [4], 2);
});

/** The third copy is newer than the second and of the same epoch. It is restored after all. */
test('later-copy-after-earlier', async () => {
  const given = await receiptsAfter(between, second);
  const { ledger_epoch: epoch, floor } = await restoredTo(third);
  assert.deepEqual({ epoch, floor }, { epoch: 5, floor: third.highest_ledger_no });
  // All three stand above the floor of the restores between, and the server has them again.
  await hears(between, [3, 4, 5], 3);
  await between.sendsTheRest({ already_held: 3 });
  const unsigned = ({ signature: _, ...receipt }: Receipt) => receipt;
  assert.deepEqual(
    (await receiptsAfter(between, second)).map(unsigned),
    given.map(unsigned).map((receipt) => ({ ...receipt, ledger_epoch: 5 })),
  );
  // They are not sent a third time.
  await hears(between, [], 0);
  assert.deepEqual((await between.sync()).answers, {});
});

/** What stood under those numbers in the epochs between is not in the third copy. */
test('floor-keeps-what-is-lost', async () => {
  const believed = (await receiptsAfter(sent, second)).filter(
    ({ ledger_no: number }) => number <= third.highest_ledger_no,
  );
  assert.ok(believed.length > 0 && believed.length < 5);
  await hears(sent, [5], 5 - believed.length);
  assert.deepEqual((await sent.sync()).answers, { received: 5 - believed.length });
  // The next night finds that the phone has more receipts than were given. And before it lets go of
  // these households it hears that they are not there.
  await checkIn(sent);
  assert.equal(reconcile().result, 'difference');
  const { answer, again } = await checkIn(sent, { due: believed });
  assert.deepEqual({ held: answer.held?.records, again }, { held: [], again: believed.length });
  await sent.sendsTheRest({ received: believed.length });
  await hearsAndSends(away, [5], 2);
});

test('nothing is lost after five restores', async (t) => {
  // The tests of the other files go on with the server that was there before.
  t.after(undoRestores);
  for (const phone of [sent, unanswered, shared, away, between, ...joined]) {
    await phone.mustBeWhole();
  }
  await checkIn(sent);
  assert.equal(reconcile().result, 'balanced');
  assert.deepEqual(await register.verify(), { broken_at: null, wrong: [] });
});

/**
 * The server does not know this member and this phone any more: they came after the copy. Their
 * number is entered again, as at the first time, and they sign in.
 */
async function joinsAgain(phone: TestPhone, { isElsewhereFirst = false } = {}): Promise<void> {
  const { memberId, device, auth, member } = phone.app;
  const { mobile } = auth.state();
  assert.ok(mobile);
  assert.equal((await phone.sync()).ending, 'sign_in_needed');
  const failures = 'SELECT record_id FROM sync_attempt WHERE consecutive_failures > 0';
  assert.deepEqual(await member.database.all(failures), []);

  const [add, peek] = ['app.modules.people.add_member', 'app.modules.signin.sms.peek'] as const;
  const names = ['--name', 'Synthetika Udaharane', '--language', 'kn'];
  inside('worker', 'python', '-m', add, '--mobile', mobile, ...names);
  const readCode = () => inside('api', 'python', '-m', peek, '--mobile', mobile);
  if (isElsewhereFirst) {
    await new TestPhone(new PhoneFolder()).signIn(mobile, readCode);
    // A number gets no second code within half a minute.
    inDatabase("UPDATE otp_code SET created_at = created_at - interval '1 hour'");
  }
  await phone.close();
  await phone.signIn(mobile, readCode);
  await phone.start();
  assert.deepEqual([phone.app.memberId, phone.app.device], [memberId, device]);
  const theirs = `SELECT count(*) FROM member WHERE '${memberId}' = ANY (former_ids || id)`;
  assert.equal(inDatabase(theirs), '1');

  await hears(phone, [2], 5);
  await phone.sendsTheRest({ received: 10 });
}
