/**
 * The server is put back to an earlier day, and no household that a phone holds is lost (S17; Part 8
 * of the master plan, "The database is restored to an earlier point").
 *
 * One server and its phones go through seven restores of its nightly copies, and each test begins
 * where the one before it ended: after one that fails, the next ones say little. The phones are the
 * whole app without its screens, with its own check-in, its own marker and its own trim.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import type { components } from '@/network/generated/api-types';
import type { Receipt } from '@/services/record-store/types';
import { PhoneFolder } from '@/storage/node/phone';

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
  restoreCheck,
  restoreFrom,
  shut,
  undoRestores,
  type Copy,
  type Raised,
} from '../runner/copies';
import { floorsIn } from '../runner/files';
import { seededHouseholds } from '../runner/households';
import { TestPhone, type Counts } from '../runner/phone';
import { register } from '../runner/register';

type CheckinAnswer = components['schemas']['CheckinAnswer'];

const DAY = 24 * 60 * 60 * 1000;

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

/** The epochs of which the server's own signed instructions have told whoever is at work here. */
const epochsOn = async (phone: TestPhone, memberId?: string): Promise<readonly number[]> => {
  const { status } = await phone.rows(memberId);
  return Object.keys(floorsIn(status))
    .map(Number)
    .sort((one, two) => one - two);
};

/**
 * One run: what waits goes first, then the phone checks in, and what the server says that it has
 * lost goes once more. The phone hears of these epochs in it, and the server answers like this.
 */
async function hears(phone: TestPhone, epochs: readonly number[], expected: Counts): Promise<void> {
  const before = await epochsOn(phone);
  const { ending, answers } = await phone.sync();
  const began = (await epochsOn(phone)).filter((epoch) => !before.includes(epoch));
  assert.deepEqual(
    { ending, answers, began },
    { ending: 'all_sent', answers: expected, began: epochs },
  );
}
/** So many go again, and nothing of what the phone holds is missing on the server. */
async function hearsAndSends(phone: TestPhone, epochs: readonly number[], count: number) {
  await hears(phone, epochs, { received: count });
  const all = phone.saved.length;
  await phone.mustHold({ received: all, onServer: all });
}

const receiptsOf = async (phone: TestPhone) =>
  (await phone.records()).flatMap(({ receipt }) => (receipt === null ? [] : [receipt]));
/** Those for what came after this copy, or after another one that ended there. */
const receiptsAfter = async (phone: TestPhone, { highest_ledger_no: last }: Copy) =>
  (await receiptsOf(phone)).filter(({ ledger_no: number }) => number > last);
/** How many households of the phone have come so far: in a copy, or without their details. */
const count = async (phone: TestPhone, state: 'secured' | 'trimmed') =>
  (await phone.records()).filter((one) => one.state === state).length;

/** The answers to check-ins as the phone hears them from here on. */
function answersChanged(phone: TestPhone, change: (answer: CheckinAnswer) => CheckinAnswer): void {
  phone.onTheWayBack = (reply) => {
    if (reply === '') return reply;
    const answer = JSON.parse(reply) as Partial<CheckinAnswer>;
    return answer.resend ? JSON.stringify(change(answer as CheckinAnswer)) : reply;
  };
}
const unchanged = (phone: TestPhone) => void (phone.onTheWayBack = (reply) => reply);

const markersEver = () => inDatabase('SELECT count(*) FROM secured_marker');

/** One phone each, by what happens to it. */
let sent: TestPhone;
let unanswered: TestPhone;
let shared: TestPhone;
/** Who collected on that phone, before somebody else signed in there. */
let whoWasThere: string;
let away: TestPhone;
let between: TestPhone;
let joined: readonly [TestPhone, TestPhone];
/** The copies, by the entry with which they end. The second and the third are of one epoch, and so
 * are the last two. */
let first: Copy;
let second: Copy;
let third: Copy;
let fourth: Copy;
let fifth: Copy;

test('secured-by-the-copy', async () => {
  sent = await phoneWith(200);
  unanswered = await TestPhone.with(seededHouseholds(1690, 5));
  await unanswered.serverFails({ name: 'drop_reply_after_commit', count: 1 });
  assert.equal((await unanswered.sync()).ending, 'failed');
  await unanswered.mustHold({ saved: 5, onServer: 5 });
  shared = await phoneWith(5);
  whoWasThere = shared.app.memberId;
  away = await phoneWith(3);
  between = await phoneWith(1);
  assert.equal(reconcile().result, 'balanced');
  first = nightlyCopy();
  assert.equal(await lookForMarker(), null);

  // Nobody has a copy of what comes now.
  await sendMore(sent, 100);
  assert.equal(await count(sent, 'secured'), 200);
  await sendMore(shared, 5);
  await sendMore(away, 2);
  joined = [await phoneWith(5), await phoneWith(5)];
  for (const phone of joined) await phone.save(seededHouseholds((seed += 1), 5));
});

/** After the first restore somebody opens the server, and nobody has begun a new epoch. */
test('floor-is-head', async () => {
  restoreFrom(first);
  await reopen();
  // They get numbers that the server has given before, to other households.
  await sendMore(between, 2);
  shut();
  assert.match(refusalToRaise(recordRestore(first)), /receipts above the last entry/);
  const raised = await restoredTo(first);
  assert.deepEqual(raised, { ledger_epoch: 2, floor: first.highest_ledger_no });
  await hearsAndSends(between, [2], 2);
});

test('restore-and-resend', async () => {
  await hearsAndSends(sent, [2], 100);
  // What the floor has left is in the copy as before.
  assert.equal(await count(sent, 'secured'), 200);
  await hears(sent, [], {});
  assert.equal(reconcile().result, 'balanced');
});

test('reply-lost-then-restore', async () => {
  // It hears of the restore first: in that run the server takes none of its households.
  await unanswered.serverFails({
    ...{ name: 'item_try_later', count: 1 },
    ...{ record_ids: unanswered.saved, reason: 'hash_mismatch' },
  });
  await unanswered.sync();
  assert.deepEqual(await epochsOn(unanswered), [2]);
  await unanswered.mustHold({ saved: 5, onServer: 5 });

  await hears(unanswered, [], { already_held: 5 });
  await unanswered.mustHold({ received: 5, onServer: 5 });
  // The server has them since before the restore, and gives the receipts that it gave then.
  const receipts = await receiptsOf(unanswered);
  assert.ok(receipts.every((one) => one.ledger_epoch === 1));
  assert.ok(receipts.every((one) => one.ledger_no <= first.highest_ledger_no));
});

test('restore-shared-phone', async () => {
  // Somebody else signs in on this phone, and the one before never does again.
  await shared.signInAs();
  await hears(shared, [2], { held: 5 });
  assert.deepEqual(await epochsOn(shared, whoWasThere), [2]);
  await shared.mustHold({ received: 5, held: 5, onServer: 10 }, whoWasThere);
});

test('joined-after-copy', async (t) => {
  await t.test('on the same phone', () => joinsAgain(joined[0]));
  await t.test('on a new phone first', () => joinsAgain(joined[1], { isElsewhereFirst: true }));
});

test('the marker of the new epoch', async () => {
  // Who collected on that phone before is back, and the copy has their sign-in.
  await shared.signInAs(whoWasThere);
  second = nightlyCopy();
  assert.equal(await lookForMarker(), null);
  // It covers the receipts of the first epoch that every floor since has left.
  await hears(unanswered, [], {});
  assert.equal(await count(unanswered, 'secured'), 5);
  await hears(sent, [], {});
  assert.equal(await count(sent, 'secured'), 300);
});

/** Of the household that somebody releases, twice: what the phone has heard, and what the server says. */
const releaseOf = async (phone: TestPhone, recordId: string) => {
  const { records } = await phone.rows();
  const heard = records.find(({ id }) => id === recordId) ?? {};
  const said = 'SELECT max(ledger_no) FROM household_release';
  return {
    heard: [heard['server_status'], heard['server_status_ledger_no'], heard['hold_reason']],
    said: ['released', Number(inDatabase(said)), null],
  };
};

test('two-restores-offline', async (t) => {
  // Three households more, which the third copy has too. Their phone hears nothing after that.
  await sendMore(between, 3);
  // One of the households that were held for them enters the counts.
  const held =
    (await shared.records()).find(({ hold_reason: reason }) => reason !== null)?.id ?? '';
  assert.deepEqual(await register.release(held), { released: 1 });
  await hears(shared, [], {});
  const before = await releaseOf(shared, held);
  assert.deepEqual(before.heard, before.said);
  await shared.mustHold({ received: 6, held: 4, onServer: 10 });
  third = nightlyCopy();
  await sendMore(sent, 5);

  const above = await receiptsAfter(away, first);
  assert.equal(above.length, 2);
  assert.ok(above.every(({ ledger_no: number }) => number < second.highest_ledger_no));
  const raised = await restoredTo(second);
  assert.deepEqual(raised, { ledger_epoch: 3, floor: second.highest_ledger_no });
  nightlyCopy();
  assert.equal(await lookForMarker(), null);

  await t.test('what the server has said of a household comes once more', async () => {
    // The restored server holds it again. Somebody releases it, and that entry has a lower number.
    assert.deepEqual(await register.release(held), { released: 1 });
    // The phone hears of the restore and of the release in one answer.
    await hears(shared, [3], {});
    const again = await releaseOf(shared, held);
    assert.ok(Number(again.said[1]) < Number(before.said[1]));
    assert.deepEqual(again.heard, again.said);
    await shared.mustHold({ received: 6, held: 4, onServer: 10 });
  });
  await t.test('somebody keeps the first instruction back', async () => {
    // The marker of the third epoch covers their numbers, and they are lost all the same.
    answersChanged(away, (answer) => ({ ...answer, resend: answer.resend.slice(1) }));
    await hears(away, [], {});
    unchanged(away);
    assert.equal(await count(away, 'secured'), 3);
  });
  await t.test('both arrive, the older one first', async () => {
    await hearsAndSends(away, [2, 3], 2);
    assert.equal(await count(away, 'secured'), 3);
  });
});

test('same-copy-twice', async () => {
  await hearsAndSends(sent, [3], 5);
  const raised = await restoredTo(second);
  assert.deepEqual(raised, { ledger_epoch: 4, floor: second.highest_ledger_no });
  const known = 'SELECT array_agg(ledger_epoch ORDER BY ledger_epoch) FROM resend_instruction';
  assert.equal(inDatabase(known), '{2,3,4}');
  await hearsAndSends(sent, [4], 5);
  await hearsAndSends(away, [4], 2);
});

/** The third copy is newer than the second and of the same epoch. It is restored after all. */
test('later-copy-after-earlier', async () => {
  const given = await receiptsAfter(between, second);
  assert.equal(given.length, 3);
  // Not higher than the floor of the epochs that began between the two copies.
  const { why_lower: why = '', ...raised } = await restoredTo(third);
  assert.deepEqual(raised, { ledger_epoch: 5, floor: second.highest_ledger_no });
  assert.ok(why.startsWith(`The restored ledger ends at ${third.highest_ledger_no}.`), why);
  // All three stand above it, and the server has them again.
  await hears(between, [3, 4, 5], { already_held: 3 });
  const unsigned = ({ signature: _, ...receipt }: Receipt) => receipt;
  assert.deepEqual(
    (await receiptsAfter(between, second)).map(unsigned),
    given.map(unsigned).map((receipt) => ({ ...receipt, ledger_epoch: 5 })),
  );
  // They are not sent a third time.
  await hears(between, [], {});
  await between.mustHold({ received: 6, onServer: 6 });
});

/** The third copy has other households under some of the numbers that they got in the fourth epoch. */
test('lost-between-two-copies', async () => {
  const numbers = (await receiptsAfter(sent, second)).map((one) => one.ledger_no);
  const alsoInTheCopy = numbers.filter((number) => number <= third.highest_ledger_no);
  assert.ok(alsoInTheCopy.length > 0 && alsoInTheCopy.length < 5, String(numbers));
  await hearsAndSends(sent, [5], 5);
});

/** The receipts that a phone had before the restore come once more, each signed by the server. */
test('old-epoch-after-resend', async () => {
  const old = new Map((await receiptsAfter(away, second)).map((one) => [one.record_id, one]));
  assert.equal(old.size, 2);
  away.onTheWayBack = (reply) => {
    if (reply === '') return reply;
    const said = JSON.parse(reply) as { items?: { record_id: string; receipt?: Receipt }[] };
    const items = said.items?.map((one) => ({ ...one, receipt: old.get(one.record_id) }));
    return items === undefined ? reply : JSON.stringify({ ...said, items });
  };
  await away.sync();
  unchanged(away);
  assert.deepEqual((await epochsOn(away)).at(-1), 5);
  await away.mustHold({ received: 3, saved: 2, onServer: 5 });

  await hears(away, [], { already_held: 2 });
  await away.mustHold({ received: 5, onServer: 5 });
  await hears(sent, [], {});
  assert.equal(reconcile().result, 'balanced');
});

/** The clock of the phone is a month ahead. It is asked for nothing: the server's time counts. */
test('clock-forward-no-trim', async () => {
  nightlyCopy();
  assert.equal(await lookForMarker(), null);
  await hears(sent, [], {});
  assert.equal(await count(sent, 'secured'), 305);
  const today = sent.clock.now().getTime();
  sent.clock.set(today + 30 * DAY);
  await hears(sent, [], {});
  assert.deepEqual([await count(sent, 'secured'), await count(sent, 'trimmed')], [305, 0]);
  sent.clock.set(today);
});

/** A restore that nobody notices. The server goes on, and gives the lost numbers once more. */
test('held-before-trim', async () => {
  fourth = nightlyCopy();
  await sendMore(sent, 2);
  fifth = nightlyCopy();
  assert.equal(await lookForMarker(), null);
  await hears(sent, [], {});
  assert.equal(await count(sent, 'secured'), 307);
  const lost = await receiptsAfter(sent, fourth);
  assert.equal(lost.length, 2);
  restoreFrom(fourth);
  const markers = markersEver();
  await reopen();
  await sendMore(away, 3);

  // Eight days later the phone hears the time, and then asks for each household that is due. But
  // nobody can open the copy, and until somebody can a phone keeps whatever it has.
  await sent.serverFails({ name: 'server_time_offset_days', count: 3, days: 8 });
  restoreCheck(fourth, 'decrypt');
  await hears(sent, [], {});
  await hears(sent, [], {});
  assert.deepEqual([await count(sent, 'secured'), await count(sent, 'trimmed')], [307, 0]);
  restoreCheck(fourth);
  await hears(sent, [], { received: 2 });
  assert.equal(await count(sent, 'trimmed'), 305);
  await sent.mustHold({ received: 307, onServer: 307 });
  const again = await receiptsAfter(sent, fourth);
  const ids = (receipts: readonly Receipt[]) => receipts.map((one) => one.record_id).sort();
  assert.deepEqual(ids(again), ids(lost));

  const written = "SELECT count(*) FROM audit_event WHERE action = 'ledger.behind_phone'";
  assert.equal(inDatabase(written), '1');
  // The copy of the next night is one of a server that has lost what phones rely on.
  nightlyCopy();
  await lookForMarker();
  assert.equal(markersEver(), markers);
  await hears(sent, [], {});
  assert.equal(await count(sent, 'secured'), 0);
});

/**
 * The operator takes the newest copy from before the loss. It has what was lost, and other
 * households under some of the numbers that were given since. It knows of no loss. The off-site
 * store does.
 */
test('a restore does not hide a loss', async () => {
  const since = await receiptsAfter(away, fourth);
  assert.ok(since.some(({ ledger_no: number }) => number <= fifth.highest_ledger_no));
  const { why_lower: why = '', ...raised } = await restoredTo(fifth);
  assert.deepEqual(raised, { ledger_epoch: 6, floor: 0 });
  assert.match(why, /^The server had lost entries that nobody told it of/);

  // So each phone sends all that it still holds, and what the server has it signs for again.
  await hears(away, [6], { already_held: 5, received: 3 });
  await hears(sent, [6], { already_held: 2 });
  await hears(between, [6], { already_held: 6 });
  await hears(unanswered, [3, 4, 5, 6], { already_held: 5 });
  for (const phone of joined) await hears(phone, [3, 4, 5, 6], { already_held: 10 });
  await hears(shared, [4, 5, 6], { already_held: 10 });

  // Of the others only the summary is left. The phone names each of them once, and none is lost.
  await hears(sent, [], {});
  const named = `SELECT count(*) FROM phone_event e,
    jsonb_array_elements_text(e.detail -> 'record_ids') WHERE e.kind = 'trimmed_above_floor'`;
  assert.equal(inDatabase(named), '305');
  const { result, totals } = reconcile();
  assert.deepEqual([result, totals['phones_with_losses']], ['balanced', 0]);
});

test('nothing is lost after seven restores', async (t) => {
  // The tests of the other files go on with the server that was there before.
  t.after(undoRestores);
  for (const phone of [sent, unanswered, away, between, ...joined]) {
    const all = phone.saved.length;
    await phone.mustHold({ received: all, onServer: all });
  }
  // Nor is the word that one of them counts.
  await shared.mustHold({ received: 6, held: 4, onServer: 10 });
  assert.deepEqual(await register.verify(), { broken_at: null, wrong: [] });
});

/**
 * The server does not know this member and this phone any more: they came after the copy. Their
 * number is entered again, as at the first time, and they sign in.
 */
async function joinsAgain(phone: TestPhone, { isElsewhereFirst = false } = {}): Promise<void> {
  const { memberId, device, auth } = phone.app;
  const { mobile } = auth.state();
  assert.ok(mobile);
  assert.equal((await phone.sync()).ending, 'sign_in_needed');
  const { attempts } = await phone.rows();
  assert.ok(attempts.every((one) => one['consecutive_failures'] === 0));

  const [add, peek] = ['app.modules.people.add_member', 'app.modules.signin.sms.peek'] as const;
  const names = ['--name', 'Synthetika Udaharane', '--language', 'kn'];
  inside('worker', 'python', '-m', add, '--mobile', mobile, ...names);
  const readCode = () => inside('api', 'python', '-m', peek, '--mobile', mobile);
  if (isElsewhereFirst) {
    const another = new TestPhone(new PhoneFolder());
    await another.start();
    await another.signIn(mobile, readCode);
    // A number gets no second code within half a minute.
    inDatabase("UPDATE otp_code SET created_at = created_at - interval '1 hour'");
  }
  await phone.signIn(mobile, readCode);
  assert.deepEqual([phone.app.memberId, phone.app.device], [memberId, device]);
  const theirs = `SELECT count(*) FROM member WHERE '${memberId}' = ANY (former_ids || id)`;
  assert.equal(inDatabase(theirs), '1');

  // The answer for the five that waited names a newer ledger than the phone knows. So it asks what
  // that is, sends them once more, and with them the five that the restore has lost.
  await hears(phone, [2], { received: 10, already_held: 5 });
  await phone.mustHold({ received: 10, onServer: 10 });
}
