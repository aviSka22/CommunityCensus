/** @jest-environment node */
import { Phone, refusal, renewed, sentCode, signedIn } from '@/dev/phone';
import { NoAnswer } from '@/network/errors';
import { RecordStoreError, type RecordStore } from '@/services/record-store/store';
import {
  ANNA,
  BINA,
  chance,
  finalOf,
  openStoreOn,
  rowsOf,
  saveAny,
} from '@/services/record-store/testing';
import type { Saved } from '@/services/record-store/types';
import { createCheckin } from '@/services/sync/checkin';
import { FACTS, FakeCheckins, newId, NOTHING_NEW } from '@/services/sync/checkin-testing';
import { dayInIndia } from '@/services/sync/moments';
import { FakeServer, TestClock, type AnswerSent } from '@/services/sync/testing';
import type { SentRecord, Transport } from '@/services/sync/transport';
import { failing } from '@/storage/node/phone';
import { watch } from '@/storage/testing';

import {
  HOUR,
  MINUTE,
  NUMBERS,
  openSendingApp,
  SECOND,
  type SendingApp,
  type SendingParts,
} from './testing';

/** So many walks, and so many acts in each of them. */
const WALKS = 40;
const ACTS = 60;
/** So many acts are one test, and the next goes on from there. After each, all is looked at. */
const IN_A_PART = 20;
/** The app is ended at one of so many steps of its storage or key store. */
const LONGEST = 100;

const DAY = 24 * HOUR;
const FULL = 13;
const BUSY_SECONDS = 90;
const MEMBERS = [ANNA, BINA] as const;
type Member = (typeof MEMBERS)[number];

const upTo = (most: number) => [...Array(most + 1).keys()];
const turn = () => new Promise((resolve) => setImmediate(resolve));

/** How the server and the way to it are, until something else comes. All of them end by itself. */
const WAYS = [
  ...['good', 'good', 'good', 'cut', 'deaf', 'slow', 'slowly taken', 'half an answer'],
  ...['a page of the hotel', 'broken', 'busy', 'busy for some', 'too large', 'spoilt on the way'],
  ...['receipts of a stranger', 'receipts for something else', 'a newer ledger'],
] as const;
/** What the server may say of a session beside that it has run out. */
const WORDS = ['member_switched_off', 'frozen', 'phone_replaced', 'phone_lost'] as const;
/** What the server may say later of a household that it has. Only one that it holds is let go. */
const LATER = ['returned', 'duplicate', 'withdrawn', 'corrected', 'cleared'] as const;

/** What all walks have come by. A walk that never meets a trouble proves nothing of it. */
const met = {
  ...{ kills: 0, changesNotSent: 0, stuck: 0, held: 0, received: 0, onCredential: 0 },
  ...{ checkins: 0, newerLedgers: 0, busyAnswers: 0, stoppedRequests: 0 },
  ...{ reportsTaken: 0, wordsHeard: 0, letGo: 0, notAskedAgain: 0, takenBack: 0 },
};

/**
 * A phone that Anna and Bina share, its server, and a hand of its own that notes what each Save has
 * confirmed. Nothing here waits for a run, so whatever comes can fall into any moment of one.
 */
async function begin(seed: number) {
  const pick = chance(seed);
  const [phone, server, clock] = [new Phone(), new FakeServer(), new TestClock()];
  /** Each revision that was saved, by member, household and number, and its hash. */
  const saved = new Map<string, string>();
  /** The households of which a change is open. None of them may go. */
  let changing = new Set<string>();
  const ownerOf = new Map<string, string>();
  /** What the server itself has signed. */
  const signatures = new Set<unknown>();
  /** What it keeps of the phone, and what it says later of the households. */
  const census = new FakeCheckins();
  census.pageSize = 2;
  /** By household: from which of these words the phone has it that it shows. */
  const heard = new Map<string, number>();
  /** The day on which the server last answered for a member, where the phone has surely noted it. */
  const heardOn = new Map<string, string>();
  /** Counts what can keep the phone from noting something. */
  let troubles = 0;
  /** Those whose sign-in is over for good, until they sign in again. */
  const expired = new Set<string>();
  /** What must never be, and was. */
  const wrong: string[] = [];

  let app: SendingApp;
  let way: (typeof WAYS)[number] = 'good';
  /** The same for the request that is on its way: it meets one trouble at most. */
  let now: (typeof WAYS)[number] = 'good';
  let isFull = false;
  let tokens = 0;
  let given = signedIn(ANNA);
  /** Whose each refresh token is. */
  const refreshes = new Map<unknown, string>();

  let isDead = false;
  let die = (): void => undefined;
  /** Storage steps until the app is ended. */
  let stepsLeft = Infinity;

  const wait = async (most: number) => {
    for (let left = pick(upTo(most)); left > 0; left -= 1) await turn();
  };
  /** One in four has a trouble where only some do, in the order in which they were first sent. */
  const isUnlucky = ({ record_id }: { record_id: string }) =>
    [...ownerOf.keys()].indexOf(record_id) % 4 === 1;

  server.arriving = async () => {
    await wait(8);
    if (now === 'cut') throw new TypeError();
  };
  server.leaving = async () => {
    await wait(8);
    if (now === 'deaf') throw new TypeError();
  };
  server.instead = (item) => {
    if (now === 'busy' || (now === 'busy for some' && isUnlucky(item))) {
      return { answer: 'try_later', reason: 'busy', retry_after_seconds: BUSY_SECONDS };
    }
    if (!isUnlucky(item)) return null;
    if (now === 'too large') return { answer: 'try_later', reason: 'too_large' };
    return now === 'spoilt on the way' ? { answer: 'try_later', reason: 'hash_mismatch' } : null;
  };
  server.receipt = (receipt) => ({
    ...receipt,
    ...(now === 'receipts for something else' && { payload_hash: 'f'.repeat(64) }),
    ...(now === 'a newer ledger' && { ledger_epoch: 2 }),
  });
  server.answer = (answer: AnswerSent) => {
    signatures.add(answer.receipt?.signature);
    return now === 'receipts of a stranger' && answer.receipt !== undefined && isUnlucky(answer)
      ? { ...answer, receipt: { ...answer.receipt, signature: `${'A'.repeat(86)}==` } }
      : answer;
  };
  const { reply } = server;
  server.reply = (items) => {
    if (now === 'a page of the hotel') return '<html>Welcome</html>';
    if (now === 'broken')
      return { error: { code: 'internal', message: { kn: 'ಇಲ್ಲ.', en: 'No.' } } };
    return reply(now === 'half an answer' ? items.slice(1) : items);
  };
  server.checkIn = (asked) => {
    if (now === 'broken') return [500, 'internal'];
    if (now === 'busy' || now === 'busy for some') return [503, 'try_later', BUSY_SECONDS];
    if (now === 'a page of the hotel') return { Welcome: true };
    const said = census.answer(asked);
    met.reportsTaken += 1;
    return now === 'half an answer' ? { ...said, events_ack: undefined } : said;
  };

  phone.otherwise = (route) => {
    if (route.endsWith('/otp/request')) return sentCode;
    if (route.endsWith('/otp/verify')) return given;
    const member = refreshes.get(phone.sent.at(-1)?.body['refresh_token']) ?? '';
    if (now === 'cut') return new NoAnswer('out_of_reach');
    if (expired.has(member)) return refusal(401, 'session_expired');
    const next = renewed((tokens += 1));
    server.sessions.set(next.access_token, member);
    refreshes.set(next.refresh_token, member);
    return next;
  };

  /** What stands between the engine and the server, and beside it, for one life of the app. */
  function aLife() {
    let isAsking = false;
    let isCheckingIn = false;
    /** By the time that goes by. The server has told this app that it wants to be left alone. */
    let leftAloneUntil = 0;

    function looked(memberId: string, items: readonly SentRecord[]): void {
      if (isAsking || isCheckingIn) wrong.push('two requests at once');
      if (clock.elapsed() < leftAloneUntil) wrong.push('a busy server was asked');
      const ids = items.map(({ record_id }) => record_id);
      if (new Set(ids).size !== ids.length || ids.length > 20) wrong.push('a wrong batch');
      if (ids.some((id) => changing.has(id))) wrong.push('a household went while it was changed');
      for (const { record_id, payload } of items) {
        const text = Buffer.from(payload, 'base64').toString();
        ownerOf.set(record_id, (JSON.parse(text) as { member_id: string }).member_id);
        if (ownerOf.get(record_id) !== memberId) wrong.push('sent for somebody else');
      }
    }
    const through =
      (send: Transport['send']): Transport['send'] =>
      async (memberId, on, items, signal) => {
        looked(memberId, items);
        [isAsking, now] = [true, way];
        server.status = now === 'broken' ? 500 : 200;
        try {
          if (now === 'slow') throw new NoAnswer('too_slow');
          const said = await send(memberId, on, items, signal);
          if (now === 'slowly taken') throw new NoAnswer('too_slow');
          if (JSON.stringify(said).includes('"busy"')) {
            met.busyAnswers += 1;
            leftAloneUntil = clock.elapsed() + BUSY_SECONDS * SECOND;
          }
          return said;
        } catch (error) {
          if (error instanceof NoAnswer && error.reason === 'stopped') met.stoppedRequests += 1;
          throw error;
        } finally {
          isAsking = false;
        }
      };
    const checkin: SendingParts['checkin'] = ({ transport, ...parts }) => {
      const checkIn: Transport['checkIn'] = async (...request) => {
        if (isAsking || isCheckingIn) wrong.push('two requests at once');
        [isCheckingIn, now] = [true, way];
        try {
          if (now === 'slow') throw new NoAnswer('too_slow');
          const said = await transport.checkIn(...request);
          if (now === 'slowly taken') throw new NoAnswer('too_slow');
          return said;
        } finally {
          isCheckingIn = false;
        }
      };
      const facts = () => Promise.resolve(FACTS);
      let answered: string[] = [];
      const run = createCheckin({
        ...{ ...parts, facts, newId, reference: NOTHING_NEW },
        transport: {
          async checkIn(...request) {
            const said = await checkIn(...request);
            answered.push(request[0]);
            // What the file says from here on is known once the run is over without a trouble.
            heardOn.delete(request[0]);
            return said;
          },
        },
      });
      return async (due) => {
        met.checkins += 1;
        if (due.moment === 'newer_epoch') met.newerLedgers += 1;
        const [before, today] = [troubles, dayInIndia(clock.now().getTime())];
        const heardToday = MEMBERS.filter(
          (one) => one !== due.own?.memberId && heardOn.get(one) === today,
        );
        answered = [];
        try {
          await run(due);
        } finally {
          // Whoever has not the app is asked about once a day (PA-68). No newer ledger comes for good.
          const again = heardToday.filter((one) => answered.includes(one));
          if (due.moment !== 'newer_epoch' && again.length > 0) wrong.push('asked twice in a day');
          met.notAskedAgain += heardToday.length - again.length;
          const isSure = troubles === before && !isDead && !isFull && phone.silent === null;
          if (isSure && !due.signal.aborted) answered.forEach((one) => heardOn.set(one, today));
        }
      };
    };
    return { through, checkin };
  }

  function hear(step: string): void {
    stepsLeft -= 1;
    if (stepsLeft <= 0 && !isDead) {
      isDead = true;
      met.kills += 1;
      die();
      phone.disk.kill();
    }
    if (isFull)
      failing(/^member-.*(INSERT INTO (receipt|sync_attempt|revision)|UPDATE record)/, FULL)(step);
  }

  /** What the phone holds now, as the next start would find it, against all that was noted. */
  async function look(): Promise<{ readonly saved: number; readonly records: number }> {
    const found = { saved: 0, records: 0 };
    const before = changing;
    changing = new Set();
    for (const memberId of MEMBERS) {
      const { store, member } = await openStoreOn(phone.disk.twin(), memberId);
      expect((await store.verifyAllHashes()).wrong).toEqual([]);
      const { records, revisions, receipts, attempts } = await rowsOf(member);
      const drafts = await member.database.all<{ id: string }>('SELECT record_id AS id FROM draft');
      drafts.forEach(({ id }) => changing.add(id));
      await member.database.close();
      const hashes = new Map(
        revisions.map(({ record_id, rev, hash }) => [`${memberId} ${record_id} ${rev}`, hash]),
      );
      for (const [name, hash] of saved) {
        if (name.startsWith(memberId)) expect([name, hashes.get(name)]).toEqual([name, hash]);
      }
      for (const { id, state, latest_rev, change_not_sent, stuck } of records) {
        const [receipt, ...more] = receipts.filter(({ record_id }) => record_id === id);
        const { consecutive_failures: failures = 0 } =
          attempts.find(({ record_id }) => record_id === id) ?? {};
        const isWaiting = state === 'saved';
        // Never called sent without a receipt, and with one the server has these very bytes.
        expect([id, more, isWaiting]).toEqual([id, [], receipt === undefined]);
        expect([id, stuck]).toEqual([id, isWaiting && Number(failures) >= 5 ? 1 : 0]);
        found.records += 1;
        if (isWaiting) found.saved += 1;
        if (receipt === undefined) continue;
        const { rev, payload_hash: hash, ledger_epoch: ledger, signature } = receipt;
        expect([id, ledger, signatures.has(signature)]).toEqual([id, 1, true]);
        const sent = revisions.find((one) => one.record_id === id && one.rev === rev);
        expect([sent?.hash, hashes.get(`${memberId} ${id} ${rev}`)]).toEqual([hash, hash]);
        const atServer = server.stored.get(String(id));
        expect(atServer).toMatchObject({ rev, receipt: { payload_hash: hash } });
        expect(atServer?.bytes.equals(Buffer.from(sent?.bytes as Uint8Array))).toBe(true);
        expect([id, change_not_sent]).toEqual([id, Number(latest_rev) > Number(rev) ? 1 : 0]);
      }
      for (const { id, state, server_status: status, server_status_ledger_no: number } of records) {
        // Beside a household stands nothing but what the server said of it, and never an older word.
        const word = census.words.find(({ said }) => said.ledger_no === number)?.said;
        const isShown = word !== undefined && word.status !== 'cleared';
        expect([id, status]).toEqual([id, isShown ? word.status : null]);
        expect([id, word?.record_id ?? id]).toEqual([id, id]);
        expect(Number(number ?? 0)).toBeGreaterThanOrEqual(heard.get(String(id)) ?? 0);
        if (typeof number === 'number') heard.set(String(id), number);
        expect([id, state === 'held' && status === 'released']).toEqual([id, false]);
      }
      met.changesNotSent += records.filter(({ change_not_sent }) => change_not_sent === 1).length;
      met.stuck += records.filter(({ stuck }) => stuck === 1).length;
    }
    met.takenBack += [...before].filter((id) => !changing.has(id)).length;
    return found;
  }

  /**
   * This member's file is opened anew now. A change in which nothing was changed is taken back then
   * (S18), and its household may go.
   */
  async function openAnew(memberId: Member): Promise<void> {
    const { member } = await openStoreOn(phone.disk.twin(), memberId);
    const { all } = member.database;
    const open = await all<{ id: string }>('SELECT record_id AS id FROM draft');
    await member.database.close();
    const isOpen = (id: string) => open.some((draft) => draft.id === id);
    for (const id of householdsOf(memberId)) if (!isOpen(id)) changing.delete(id);
  }

  /** Until an app is there that nothing has ended. */
  async function start(): Promise<void> {
    for (;;) {
      isDead = false;
      const { seen } = watch(phone.disk, hear);
      try {
        app = await openSendingApp({
          ...{ phone, server, clock, ...aLife() },
          chance: () => pick(upTo(10)) / 10,
        });
      } catch (error) {
        if (!isDead) throw error;
        // It was ended before anything stood on the screen. The next one starts.
        phone.disk.fault = () => undefined;
        clock.forget();
        continue;
      }
      app.engine.subscribe((event) => {
        if (seen.most > 1) wrong.push('two in one file');
        const ids = [
          ...app.engine.status().inFlight,
          ...(event?.kind === 'record_changed' ? event.recordIds : []),
        ];
        const here = app.auth.state().memberId;
        if (ids.some((id) => ownerOf.has(id) && ownerOf.get(id) !== here)) {
          wrong.push('told of another');
        }
      });
      if (!isDead) return;
      end();
    }
  }
  function end(): void {
    stepsLeft = Infinity;
    phone.disk.fault = () => undefined;
    try {
      app.end();
    } catch {
      // It is over. What was on its way finds nobody.
    }
  }

  const records = (): RecordStore | null => app.store.records();
  /** Refused, as it may be. Anything else is a fault. */
  const refused = (error: unknown): null => {
    const may = ['sending', 'not_saved', 'already_open', ...(isFull ? ['storage_full'] : [])];
    if (error instanceof RecordStoreError && may.includes(error.trouble)) return null;
    throw error;
  };
  const note = (memberId: string, { recordId, rev, hash }: Saved) =>
    void saved.set(`${memberId} ${recordId} ${rev}`, hash);
  const householdsOf = (memberId: string) => [
    ...new Set(
      [...saved.keys()]
        .filter((name) => name.startsWith(memberId))
        .map((name) => name.split(' ')[1] ?? ''),
    ),
  ];
  async function endChange(store: RecordStore, id: string, isKept: boolean): Promise<void> {
    changing.delete(id);
    if (!isKept) return store.discardChangeDraft(id);
    const change = await store
      .save(id, finalOf({ head_name: `ಬದಲು ${saved.size}` }))
      .catch(refused);
    if (change === null) changing.add(id);
    else note(store.memberId, change);
  }
  const signIn = async (member: Member) => {
    phone.silent = null;
    isFull = false;
    expired.delete(member);
    server.refused.delete(member);
    tokens += 1;
    if (records()?.memberId !== member) await openAnew(member);
    given = signedIn(member, { device_id: member, access_token: `cca_${member}_${tokens}` });
    server.sessions.set(given.access_token, member);
    server.credentials.set(given.upload_credential, member);
    refreshes.set(given.refresh_token, member);
    await app.auth.requestCode(NUMBERS[member] ?? '');
    await app.auth.verifyCode('123456');
  };

  const acts: Readonly<Record<string, () => Promise<unknown>>> = {
    async save() {
      const store = records();
      if (store === null) return;
      const one = await saveAny(store).catch(refused);
      if (one !== null) note(store.memberId, one);
    },
    async change() {
      const store = records();
      if (store === null) return;
      const id = pick([undefined, ...householdsOf(store.memberId)]);
      if (id === undefined) return;
      if ((await store.openChangeDraft(id).catch(refused)) === null) return;
      changing.add(id);
      // One in three only looks into it.
      if (saved.size % 3 > 0) await store.putAnswer(id, null, 'head_name', 'ಬದಲು');
      await wait(20);
      // The app may have been ended meanwhile. Whoever was changing this then does no more.
      if (isDead || store !== records()) return;
      if (pick([true, true, false])) await endChange(store, id, pick([true, true, false]));
    },
    async endChange() {
      const store = records();
      if (store === null) return;
      const open = householdsOf(store.memberId).filter((id) => changing.has(id));
      if (open.length > 0) await endChange(store, pick(open), pick([true, false]));
    },
    signIn: () => signIn(pick(MEMBERS)),
    async wayChanges() {
      way = pick(WAYS);
    },
    async sessionEnds() {
      const member = pick(MEMBERS);
      if (pick([true, false])) return void server.refused.set(member, [403, pick(WORDS)]);
      expired.add(member);
      for (const [token, one] of server.sessions) if (one === member) server.sessions.delete(token);
    },
    timePasses() {
      troubles += 1;
      const time = pick([SECOND, 30 * SECOND, 2 * MINUTE, 11 * MINUTE, HOUR, DAY]);
      return clock.pass(time, () => wait(30));
    },
    async clockIsSet() {
      troubles += 1;
      clock.set(clock.now().getTime() + pick([-3 * 365 * DAY, -DAY, -HOUR, HOUR, 30 * DAY]));
    },
    async serverSays() {
      if (server.stored.size === 0) return;
      const [id, { holdReason }] = pick([...server.stored]);
      const words = holdReason === undefined ? LATER : ([...LATER, 'released'] as const);
      census.say(ownerOf.get(id) ?? '', id, pick(words), pick([undefined, 'incomplete']));
    },
    async leave() {
      app.start.leave();
    },
    async front() {
      app.start.front();
    },
    async network() {
      app.start.network();
    },
    async syncNow() {
      void app.triggers.syncNow();
    },
    async push() {
      void app.triggers.onPush();
    },
    async background() {
      const budget = new AbortController();
      void app.triggers.inBackground(budget.signal);
      await wait(40);
      if (pick([true, false])) budget.abort();
    },
    async storageIsFull() {
      troubles += 1;
      isFull = pick([true, false]);
    },
    async keyStoreIsSilent() {
      troubles += 1;
      const other = MEMBERS.find((member) => member !== app.auth.state().memberId);
      phone.silent = pick([null, new RegExp(`^(dbkey|upload)\\.${other}`)]);
    },
    async restart() {
      end();
      for (const member of MEMBERS) await openAnew(member);
      await start();
    },
    async kill() {
      troubles += 1;
      stepsLeft = pick(upTo(LONGEST)) + 1;
    },
  };
  const MORE_OFTEN = [
    ...['save', 'save', 'save', 'change', 'change', 'endChange'],
    ...['signIn', 'syncNow', 'wayChanges', 'kill', 'serverSays', 'serverSays'],
  ];
  const all = [...Object.keys(acts), ...MORE_OFTEN];

  /** One act, and what stands on the phone where it ended the app. */
  async function act(): Promise<string> {
    const what = pick(all);
    const died = new Promise<void>((resolve) => (die = resolve));
    const done = (acts[what]?.() ?? Promise.resolve()).catch((error: unknown) => {
      if (!isDead) throw error;
    });
    await Promise.race([done, died]);
    await wait(20);
    if (!isDead) return what;
    end();
    await look();
    phone.silent = null;
    await start();
    return `${what}, and the app was ended`;
  }

  /** Every trouble is over, and both have the app before them again. */
  async function allIsWell(): Promise<void> {
    stepsLeft = Infinity;
    [way, isFull, phone.silent] = ['good', false, null];
    if (isDead) {
      // The last act was over already when it was ended.
      end();
      await start();
    }
    await app.toFront();
    for (const member of [...MEMBERS, ANNA] as const) {
      await signIn(member);
      await app.quiet();
      const store = records();
      if (store === null) throw new Error(`The gate says ${app.store.state().protection}.`);
      const drafts = householdsOf(member).filter((id) => changing.has(id));
      for (const id of drafts) await endChange(store, id, true);
      await app.quiet();
      await app.pass(70 * MINUTE);
      await app.triggers.syncNow();
    }
  }

  await start();
  return {
    ...{ act, look, allIsWell, wrong, server, census, heard, end },
    status: () => app.engine.status(),
  };
}

type World = Awaited<ReturnType<typeof begin>>;

describe.each(upTo(WALKS - 1).map((at) => at + 1))('whatever comes (seed %i)', (seed) => {
  /** Undefined before the first act. Null once a part has failed, for the walk ends there. */
  let world: World | null | undefined;
  const done: string[] = [];

  async function goOn(part: (here: World) => Promise<void>): Promise<void> {
    const here = world === undefined ? await begin(seed) : world;
    world = null;
    if (here === null) throw new Error('A part before this one has failed.');
    try {
      await part(here);
    } catch (error) {
      throw new Error(`After ${done.join(', ')}`, { cause: error });
    }
    world = here;
  }

  it.each(upTo(ACTS / IN_A_PART - 1).map((part) => (part + 1) * IN_A_PART))(
    'none is lost and none is called sent that is not, up to act %i',
    (last) =>
      goOn(async (here) => {
        while (done.length < last) {
          done.push(await here.act());
          expect(here.wrong).toEqual([]);
        }
        await here.look();
      }),
  );

  it('all are sent, each of them once, when all is well again', () =>
    goOn(async (here) => {
      await here.allIsWell();
      const { saved, records } = await here.look();
      expect(here.wrong).toEqual([]);
      expect({ saved, waiting: here.status().waiting }).toEqual({ saved: 0, waiting: 0 });
      const { census, heard, server } = here;
      // Each household that is on the phone is at the server, once, and nothing else is.
      expect(server.stored.size).toBe(records);
      // Each member has heard the newest word on each of theirs, and no report was too much.
      const newest = census.words.map(({ said }) => [said.record_id, said.ledger_no] as const);
      expect([...heard].sort()).toEqual([...new Map(newest)].sort());
      expect(census.refused).toEqual([]);
      here.end();
      const { stored, requests, checkins } = server;
      const isHeld = [...stored.values()].map(({ holdReason }) => holdReason !== undefined);
      met.held += isHeld.filter(Boolean).length;
      met.received += isHeld.filter((is) => !is).length;
      met.onCredential += requests.filter(({ on }) => on.startsWith('ccu_')).length;
      met.wordsHeard += heard.size;
      met.letGo += census.words.filter(({ said }) => said.status === 'released').length;
      // The credential goes alone (security.md, section 4).
      const all = [...requests, ...checkins];
      expect(all.filter(({ on }) => on.includes(' and '))).toEqual([]);
    }));
});

it('the walks have met every trouble that they are there for', () => {
  for (const [what, times] of Object.entries(met)) expect([what, times > 0]).toEqual([what, true]);
});
