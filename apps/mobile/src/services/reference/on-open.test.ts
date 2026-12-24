/** @jest-environment node */
import type { RecordStore } from '@/services/record-store/store';
import { ANNA, BINA, openStoreOn, saveAny } from '@/services/record-store/testing';
import { createEngine } from '@/services/sync/engine';
import { FakeServer, SignIns, TestClock } from '@/services/sync/testing';
import { createTriggers } from '@/services/sync/triggers';
import { PhoneFolder } from '@/storage/node/phone';

import { startOnOpen } from './on-open';

const turn = () => new Promise((resolve) => setImmediate(resolve));

/** The app with its real engine. What the server is asked for is written down in its order. */
function start() {
  const server = new FakeServer();
  const who = new SignIns(server);
  const asked: string[] = [];
  server.arriving = () => void asked.push('households');
  let records: RecordStore | null | undefined;
  const gate = new Set<() => void>();
  const open = {
    records: () => records ?? null,
    hasLooked: () => records !== undefined,
    subscribe: (listener: () => void) => {
      gate.add(listener);
      return () => void gate.delete(listener);
    },
    keptWaiting: () => 0,
    others: { list: () => [], open: () => Promise.resolve(null) },
  };
  let isSeen = true;
  const fronts = new Set<(isInFront: boolean) => void>();
  const front = {
    isInFront: () => isSeen,
    onChange: (listener: (isInFront: boolean) => void) => {
      fronts.add(listener);
      return () => void fronts.delete(listener);
    },
  };
  const engine = createEngine({
    ...{ open, transport: who.transport(), keys: server.keys, clock: new TestClock() },
    ...{ chance: () => 0, serverTime: () => null },
  });
  let isAnswered = Promise.resolve();
  const fetch = (what: string) => async () => {
    asked.push(`${what} for ${records?.memberId === ANNA ? 'Anna' : 'Bina'}`);
    await isAnswered;
    asked.push(`${what} is here`);
  };
  const fetches = [fetch('the form'), fetch('a list')];
  const { records: now } = open;
  const stop = startOnOpen({ records: now, engine, isInFront: front.isInFront, fetches });
  const onNetwork = () => () => undefined;
  const triggers = createTriggers({ engine, open, front, onNetwork });
  triggers.start();
  /** Waits until no run is under way, and nothing that was started stands before one. */
  const quiet = async () => {
    for (let turns = 0; turns < 50 || engine.status().isRunning; turns += 1) await turn();
  };
  const bring = (isInFront: boolean) => {
    isSeen = isInFront;
    fronts.forEach((listener) => listener(isInFront));
  };
  return {
    ...{ server, who, asked, triggers, stop, quiet },
    leave: () => bring(false),
    bringToFront: () => bring(true),
    /** Nothing that is asked for is answered until what this gives is called. */
    hold: () => {
      let answer = (): void => undefined;
      isAnswered = new Promise((resolve) => (answer = resolve));
      return () => answer();
    },
    show: async (next: RecordStore | null) => {
      records = next;
      gate.forEach((listener) => listener());
      await quiet();
    },
  };
}
const FOR_ANNA = ['the form for Anna', 'the form is here', 'a list for Anna', 'a list is here'];
const FOR_BINA = FOR_ANNA.map((line) => line.replace('Anna', 'Bina'));

/** The file of a member, with so many households that wait. */
async function fileOf(member: string, households: number, phone = new PhoneFolder()) {
  const { store } = await openStoreOn(phone, member);
  for (let time = 0; time < households; time += 1) await saveAny(store);
  return store;
}

describe('the form and the lists are asked for', () => {
  it('one after the other, when the households of who opened the app have gone', async () => {
    const { who, asked, show } = start();
    const annas = await fileOf(ANNA, 21);
    who.signIn(ANNA);
    await show(annas);
    expect(asked).toEqual(['households', 'households', ...FOR_ANNA]);
    expect(await annas.countWaiting()).toBe(0);
  });

  it('where nothing waits to be sent', async () => {
    const { who, asked, show } = start();
    who.signIn(ANNA);
    await show(await fileOf(ANNA, 0));
    expect(asked).toEqual(FOR_ANNA);
  });

  it.each<[string, (server: FakeServer) => void]>([
    ['are put off', (server) => (server.instead = () => ({ answer: 'try_later' }))],
    ['get no answer', (server) => (server.leaving = () => Promise.reject(new TypeError()))],
  ])('also where the households %s', async (_what, spoil) => {
    const { server, who, asked, show } = start();
    spoil(server);
    who.signIn(ANNA);
    await show(await fileOf(ANNA, 1));
    expect(asked).toEqual(['households', ...FOR_ANNA]);
  });

  it('once, however often there is a run after it', async () => {
    const { who, asked, show, quiet, bringToFront } = start();
    const annas = await fileOf(ANNA, 0);
    who.signIn(ANNA);
    await show(annas);
    bringToFront();
    await saveAny(annas);
    await quiet();
    expect(asked).toEqual([...FOR_ANNA, 'households']);
  });

  it('again for whoever signs in next, and for who comes back', async () => {
    const { who, asked, show } = start();
    const phone = new PhoneFolder();
    who.signIn(ANNA);
    await show(await fileOf(ANNA, 0, phone));
    who.signIn(BINA);
    await show(await fileOf(BINA, 1, phone));
    who.signIn(ANNA);
    await show(await fileOf(ANNA, 0, phone));
    expect(asked).toEqual([...FOR_ANNA, 'households', ...FOR_BINA, ...FOR_ANNA]);
  });

  it('after the households also where the same member opens the app again', async () => {
    const { who, asked, show } = start();
    const phone = new PhoneFolder();
    who.signIn(ANNA);
    await show(await fileOf(ANNA, 0, phone));
    await show(await fileOf(ANNA, 1, phone));
    expect(asked).toEqual([...FOR_ANNA, 'households', ...FOR_ANNA]);
  });

  it('for who is signed in now, though the households of the one before were on their way', async () => {
    const { server, who, asked, show } = start();
    const phone = new PhoneFolder();
    const annas = await fileOf(ANNA, 1, phone);
    const binas = await fileOf(BINA, 1, phone);
    const haveArrived = new Promise<void>((resolve) => {
      server.leaving = () => {
        server.leaving = () => undefined;
        resolve();
        return new Promise(() => undefined);
      };
    });
    who.signIn(ANNA);
    void show(annas);
    await haveArrived;
    who.signIn(BINA);
    await show(binas);
    // Nobody waits for the answer to Anna's.
    expect(asked).toEqual(['households', 'households', ...FOR_BINA]);
  });

  it('only while somebody has the app before them, and then as soon as somebody does', async () => {
    const { who, asked, show, triggers, leave, bringToFront, quiet } = start();
    leave();
    who.signIn(ANNA);
    await show(await fileOf(ANNA, 1));
    await triggers.inBackground(new AbortController().signal);
    await quiet();
    expect(asked).toEqual(['households']);
    bringToFront();
    await quiet();
    expect(asked).toEqual(['households', ...FOR_ANNA]);
  });
});

it('asks for nothing where nobody is signed in, and nothing after it was stopped', async () => {
  const { who, asked, show, stop } = start();
  await show(null);
  expect(asked).toEqual([]);
  stop();
  who.signIn(ANNA);
  await show(await fileOf(ANNA, 0));
  expect(asked).toEqual([]);
});

it('keeps no household waiting for an answer about the form', async () => {
  const { who, asked, show, quiet, hold } = start();
  const annas = await fileOf(ANNA, 0);
  const answer = hold();
  who.signIn(ANNA);
  await show(annas);
  await saveAny(annas);
  await quiet();
  expect(asked).toEqual(['the form for Anna', 'households']);
  expect(await annas.countWaiting()).toBe(0);
  answer();
  await quiet();
  expect(asked).toEqual(['the form for Anna', 'households', ...FOR_ANNA.slice(1)]);
});
