/** @jest-environment node */
import type { RecordStore } from '@/services/record-store/store';
import { ANNA, BINA, openStoreOn, rowsOf, saveAny } from '@/services/record-store/testing';
import { PhoneFolder } from '@/storage/node/phone';

import { createEngine } from './engine';
import { FakeServer, SignIns, TestClock } from './testing';
import { createTriggers } from './triggers';

/** Something that is listened to. */
function bell<Told extends unknown[] = []>() {
  const listeners = new Set<(...told: Told) => void>();
  return {
    subscribe: (listener: (...told: Told) => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    ring: (...told: Told) => [...listeners].forEach((listener) => listener(...told)),
    listeners,
  };
}

/** The app on a phone where one household of Anna's waits. Nothing is open yet. */
async function appWithOne() {
  const phone = new PhoneFolder();
  const anna = await openStoreOn(phone);
  await saveAny(anna.store);
  const server = new FakeServer();
  const who = new SignIns(server);
  who.signIn(ANNA);

  let records: RecordStore | null | undefined;
  let isInFront = true;
  const gate = bell();
  const fronts = bell<[isInFront: boolean]>();
  const network = bell();
  const open = {
    records: () => records ?? null,
    hasLooked: () => records !== undefined,
    subscribe: gate.subscribe,
    keptWaiting: () => 0,
    others: { list: () => [], open: () => Promise.resolve(null) },
  };
  const engine = createEngine({
    ...{ open, transport: who.transport(), keys: server.keys, clock: new TestClock() },
    ...{ chance: () => 0, serverTime: () => null },
  });
  const triggers = createTriggers({
    ...{ engine, open, onNetwork: network.subscribe },
    front: { isInFront: () => isInFront, onChange: fronts.subscribe },
  });
  const show = (next: RecordStore | null) => {
    records = next;
    gate.ring();
  };
  const bring = (is: boolean) => {
    isInFront = is;
    fronts.ring(is);
  };
  const front = { ...fronts, ring: () => bring(true) };
  /** Nothing gets through to the server from here on, until what this gives is called. */
  const cut = () => {
    server.leaving = () => Promise.reject(new TypeError());
    return () => void (server.leaving = () => undefined);
  };
  const asked = () => server.requests.length;
  const turn = () => new Promise((resolve) => setImmediate(resolve));
  const underWay = async () => {
    while (asked() === 0) await turn();
  };
  /** Waits until no run is under way, and nothing that was started stands before one. */
  const quiet = async () => {
    for (let turns = 0; turns < 50 || engine.status().isRunning; turns += 1) await turn();
  };
  const app = { engine, triggers, gate, front, bring, network, show, quiet, underWay, asked, cut };
  return { phone, anna, server, who, ...app };
}

describe('a run is started by', () => {
  it('the app that is opened, as soon as the file of the member is open', async () => {
    const { anna, triggers, show, quiet, asked, engine } = await appWithOne();
    triggers.start();
    await quiet();
    expect(asked()).toBe(0);
    show(anna.store);
    await quiet();
    expect(asked()).toBe(1);
    expect(engine.state().last).toMatchObject({ ending: 'all_sent', received: 1 });
  });

  it('the app that is brought to the front', async () => {
    const { anna, cut, triggers, bring, show, quiet, asked } = await appWithOne();
    const connect = cut();
    triggers.start();
    show(anna.store);
    await quiet();
    expect(asked()).toBe(1);
    connect();
    bring(false);
    await quiet();
    expect(asked()).toBe(1);
    bring(true);
    await quiet();
    expect(asked()).toBe(2);
    expect(await anna.store.countWaiting()).toBe(0);
  });

  it('a network that is back, or is another one', async () => {
    const { anna, cut, triggers, network, show, quiet, asked } = await appWithOne();
    const connect = cut();
    triggers.start();
    show(anna.store);
    await quiet();
    connect();
    network.ring();
    await quiet();
    expect(asked()).toBe(2);
    expect(await anna.store.countWaiting()).toBe(0);
  });

  it('a Save', async () => {
    const { anna, triggers, show, quiet, asked } = await appWithOne();
    triggers.start();
    show(anna.store);
    await quiet();
    await saveAny(anna.store);
    await quiet();
    expect(asked()).toBe(2);
    expect(await anna.store.countByState()).toMatchObject({ saved: 0, received: 2 });
  });

  it('Sync now, which tells how it went', async () => {
    const { anna, triggers, show, asked } = await appWithOne();
    show(anna.store);
    expect(asked()).toBe(0);
    expect(await triggers.syncNow()).toMatchObject({ ending: 'all_sent', received: 1 });
    expect(asked()).toBe(1);
  });
});

it('starts no second run, whichever trigger comes during one', async () => {
  const { anna, server, triggers, front, show, quiet, underWay, asked } = await appWithOne();
  let answer = (): void => undefined;
  server.arriving = () => new Promise((resolve) => (answer = resolve));
  triggers.start();
  show(anna.store);
  await underWay();
  front.ring();
  await saveAny(anna.store);
  expect(await triggers.syncNow()).toBeNull();
  expect(asked()).toBe(1);

  // The one run takes the household that was saved during it, and that is all.
  server.arriving = () => undefined;
  answer();
  await quiet();
  expect(asked()).toBe(2);
  expect(await anna.store.countByState()).toMatchObject({ saved: 0, received: 2 });
});

it('is not lost where the file of a member opens just as another run finds nobody', async () => {
  const { anna, triggers, show, quiet, asked } = await appWithOne();
  triggers.start();
  show(null);
  await quiet();
  void triggers.syncNow();
  show(anna.store);
  await quiet();
  expect(asked()).toBe(1);
  expect(await anna.store.countByState()).toMatchObject({ saved: 0, received: 1 });
});

it('starts none where nobody is signed in, or the gate is closed', async () => {
  const { triggers, front, network, show, quiet, asked, engine } = await appWithOne();
  triggers.start();
  show(null);
  front.ring();
  network.ring();
  expect(await triggers.syncNow()).toBeNull();
  expect(await triggers.onPush()).toBeNull();
  await quiet();
  expect(asked()).toBe(0);
  expect(engine.state().last).toBeNull();
});

it('starts none for a file that is opened while nobody has the app before them', async () => {
  const { anna, triggers, bring, show, quiet, asked } = await appWithOne();
  bring(false);
  triggers.start();
  show(anna.store);
  await quiet();
  expect(asked()).toBe(0);
  // The phone asks for one itself, and it is over when the run is.
  expect(await triggers.inBackground(new AbortController().signal)).toMatchObject({ received: 1 });
  expect(asked()).toBe(1);
});

it('never starts one by what a run itself has done, or by a gate that opens nothing new', async () => {
  const { anna, cut, triggers, gate, front, show, quiet, asked } = await appWithOne();
  cut();
  triggers.start();
  show(anna.store);
  await quiet();
  gate.ring();
  await quiet();
  expect(asked()).toBe(1);
  for (let time = 2; time <= 5; time += 1) {
    front.ring();
    await quiet();
    expect(asked()).toBe(time);
  }
});

it('starts none for what is typed into a form, though a household waits', async () => {
  const { anna, cut, triggers, show, quiet, asked } = await appWithOne();
  cut();
  triggers.start();
  show(anna.store);
  await quiet();
  const { recordId } = await anna.store.createDraft(1, 'meeting');
  for (const name of ['ಅ', 'ಅಆ', 'ಅಆಇ']) {
    await anna.store.putAnswer(recordId, null, 'head_name', name);
  }
  await quiet();
  expect(asked()).toBe(1);
});

describe('a member who signs in during a run', () => {
  it('has their own run after it, in their own name', async () => {
    const { phone, anna, server, who, triggers, show, quiet, engine } = await appWithOne();
    const bina = await openStoreOn(phone, BINA);
    await saveAny(bina.store);
    server.arriving = async () => {
      if (server.requests.length > 1) return;
      who.signIn(BINA);
      show(bina.store);
      await anna.member.database.close();
    };
    triggers.start();
    show(anna.store);
    await quiet();
    expect(server.requests.map(({ on }) => on)).toEqual([`cca_${ANNA}`, `cca_${BINA}`]);
    expect(engine.state().last).toMatchObject({ memberId: BINA, ending: 'all_sent', received: 1 });
    expect((await rowsOf(bina.member)).records).toMatchObject([{ state: 'received' }]);
    // Anna's household is at the server, and still waits for its receipt in her file.
    const again = await openStoreOn(phone);
    expect((await rowsOf(again.member)).records).toMatchObject([{ state: 'saved' }]);
  });

  it('is followed from then on, and the one before no longer', async () => {
    const { phone, anna, cut, who, triggers, show, quiet, asked } = await appWithOne();
    const bina = await openStoreOn(phone, BINA);
    triggers.start();
    show(anna.store);
    await quiet();
    who.signIn(BINA);
    show(bina.store);
    await quiet();
    expect(asked()).toBe(1);
    cut();
    await saveAny(bina.store);
    await quiet();
    expect(asked()).toBe(2);
    await saveAny(anna.store);
    await quiet();
    expect(asked()).toBe(2);
  });

  it('stays in the one that is under way when they are the same member', async () => {
    const { phone, anna, server, who, triggers, show, quiet, engine } = await appWithOne();
    const again = (await openStoreOn(phone)).store;
    server.sessions.clear();
    server.arriving = () => {
      if (server.requests.length > 1) return;
      // The new sign-in is done while the server still refuses the old session.
      show(again);
    };
    who.renew = () => {
      const refused = Promise.resolve(null);
      who.signIn(ANNA);
      return refused;
    };
    triggers.start();
    show(anna.store);
    await quiet();
    // The credential took over at once. Nothing had to wait for the new sign-in.
    expect(server.requests.map(({ on }) => on)).toEqual([`cca_${ANNA}`, `ccu_${ANNA}`]);
    expect(await again.countByState()).toMatchObject({ saved: 0, held: 1 });
    expect(engine.state().last).toMatchObject({ ending: 'all_sent' });
  });
});

it.each([
  ['before somebody', true],
  ['in the background', false],
])('ends the request of a member who is gone, with the app %s', async (_where, isInFront) => {
  const { anna, server, engine, triggers, bring, show, underWay } = await appWithOne();
  server.arriving = () => new Promise(() => undefined);
  triggers.start();
  show(anna.store);
  await underWay();
  if (!isInFront) bring(false);
  show(null);
  await engine.whenIdle();
  expect(engine.status()).toMatchObject({ isRunning: false, waiting: 0 });
  expect((await rowsOf(anna.member)).records).toMatchObject([{ state: 'saved' }]);
});

it('starts nothing any more after its end, and follows nobody', async () => {
  const { anna, triggers, gate, front, network, show, quiet, asked } = await appWithOne();
  const stop = triggers.start();
  show(anna.store);
  await quiet();
  stop();
  const heard = [gate, front, network].map(({ listeners }) => listeners.size);
  expect(heard).toEqual([0, 0, 0]);
  await saveAny(anna.store);
  show(null);
  show(anna.store);
  await quiet();
  expect(asked()).toBe(1);
});
