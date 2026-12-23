/** @jest-environment node */
import type { RecordStore } from '@/services/record-store/store';
import { ANNA, BINA, openStoreOn, rowsOf, saveAny } from '@/services/record-store/testing';
import { PhoneFolder } from '@/storage/node/phone';

import { createSender } from './sender';
import { FakeServer, SignIns } from './testing';
import { createTriggers, recordsIn } from './triggers';

/** Something that is listened to. */
function bell() {
  const listeners = new Set<() => void>();
  return {
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    ring: () => [...listeners].forEach((listener) => listener()),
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

  let records: RecordStore | null = null;
  const gate = bell();
  const front = bell();
  const open = { records: () => records, subscribe: gate.subscribe };
  const sender = createSender({
    recordsOf: recordsIn(open),
    transport: who.transport(),
    keys: server.keys,
  });
  const triggers = createTriggers({ sender, open, onFront: front.subscribe });
  const show = (next: RecordStore | null) => {
    records = next;
    gate.ring();
  };
  const asked = () => server.requests.length;
  const turn = () => new Promise((resolve) => setImmediate(resolve));
  const underWay = async () => {
    while (asked() === 0) await turn();
  };
  /** Waits until no run is under way, and nothing that was started stands before one. */
  const quiet = async () => {
    for (let turns = 0; turns < 50 || sender.state().sendingFor !== null; turns += 1) await turn();
  };
  const app = { sender, triggers, gate, front, show, quiet, underWay, asked };
  return { phone, anna, server, who, ...app };
}

describe('a run is started by', () => {
  it('the app that is opened, as soon as the file of the member is open', async () => {
    const { anna, triggers, show, quiet, asked, sender } = await appWithOne();
    triggers.start();
    await quiet();
    expect(asked()).toBe(0);
    show(anna.store);
    await quiet();
    expect(asked()).toBe(1);
    expect(sender.state().last).toMatchObject({ ending: 'all_sent', received: 1 });
  });

  it('the app that is brought to the front', async () => {
    const { anna, server, triggers, front, show, quiet, asked } = await appWithOne();
    server.instead = () => ({ answer: 'try_later', reason: 'busy' });
    triggers.start();
    show(anna.store);
    await quiet();
    expect(asked()).toBe(1);
    server.instead = () => null;
    front.ring();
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

it('starts none where nobody is signed in, or the gate is closed', async () => {
  const { triggers, front, show, quiet, asked, sender } = await appWithOne();
  triggers.start();
  show(null);
  front.ring();
  expect(await triggers.syncNow()).toBeNull();
  await quiet();
  expect(asked()).toBe(0);
  expect(sender.state().last).toBeNull();
});

it('sends for nobody while the households of somebody else are open', async () => {
  const { sender, anna, show, asked } = await appWithOne();
  show(anna.store);
  expect(await sender.runOnce(BINA)).toBeNull();
  expect(asked()).toBe(0);
  expect(await sender.runOnce(ANNA)).toMatchObject({ received: 1 });
});

it('never starts one by what a run itself has done, or by a gate that opens nothing new', async () => {
  const { anna, server, triggers, gate, front, show, quiet, asked } = await appWithOne();
  server.instead = () => ({ answer: 'try_later', reason: 'busy' });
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
  const { anna, server, triggers, show, quiet, asked } = await appWithOne();
  server.instead = () => ({ answer: 'try_later', reason: 'busy' });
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
    const { phone, anna, server, who, triggers, show, quiet, sender } = await appWithOne();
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
    expect(sender.state().last).toMatchObject({ memberId: BINA, ending: 'all_sent', received: 1 });
    expect((await rowsOf(bina.member)).records).toMatchObject([{ state: 'received' }]);
    // Anna's household is at the server, and still waits for its receipt in her file.
    const again = await openStoreOn(phone);
    expect((await rowsOf(again.member)).records).toMatchObject([{ state: 'saved' }]);
  });

  it('is followed from then on, and the one before no longer', async () => {
    const { phone, anna, server, who, triggers, show, quiet, asked } = await appWithOne();
    const bina = await openStoreOn(phone, BINA);
    triggers.start();
    show(anna.store);
    await quiet();
    who.signIn(BINA);
    show(bina.store);
    await quiet();
    expect(asked()).toBe(1);
    server.instead = () => ({ answer: 'try_later', reason: 'busy' });
    await saveAny(bina.store);
    await quiet();
    expect(asked()).toBe(2);
    await saveAny(anna.store);
    await quiet();
    expect(asked()).toBe(2);
  });

  it('has one too when they are the same member, whose session was over', async () => {
    const { phone, anna, server, who, triggers, show, quiet, sender } = await appWithOne();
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
    expect(sender.state().last).toMatchObject({ ending: 'all_sent' });
  });
});

it('starts nothing any more after its end, and follows nobody', async () => {
  const { anna, triggers, gate, front, show, quiet, asked } = await appWithOne();
  const stop = triggers.start();
  show(anna.store);
  await quiet();
  stop();
  expect([gate.listeners.size, front.listeners.size]).toEqual([0, 0]);
  await saveAny(anna.store);
  show(null);
  show(anna.store);
  await quiet();
  expect(asked()).toBe(1);
});
