/** @jest-environment node */
import type { Phone } from '@/dev/phone';
import { ANNA, openStoreOn } from '@/services/record-store/testing';
import {
  appWith,
  cut,
  HOUR,
  openSendingApp,
  type SendingApp,
  type SendingParts,
} from '@/services/sending/testing';
import { createDatabaseKeys } from '@/storage/key-manager';
import { STEPS, STRUCTURE_VERSION as OWN } from '@/storage/migrations/steps';
import { memoryKeys, nodeRandom } from '@/storage/node';
import { Killed, PhoneFolder } from '@/storage/node/phone';
import type { Connection } from '@/storage/ports';

import { openBeside, type MemberFileParts } from './search';
import { markStructure } from './structure';

let mockApp: SendingApp | null = null;
const mockParts: { -readonly [Part in keyof MemberFileParts]?: MemberFileParts[Part] } = {};
jest.mock('@/services/local-store', () => ({
  localStore: { records: () => mockApp?.store.records() ?? null },
}));
jest.mock('./toolchain/phone-parts', () => ({
  get memberFileParts() {
    return mockParts;
  },
}));

/** The page of the checks is one of this app, and opens the files of its phone. */
function show(app: SendingApp, { disk, keys }: Phone): SendingApp {
  mockApp = app;
  mockParts.storage = disk.parts().storage;
  mockParts.keys = createDatabaseKeys(memoryKeys(keys), nodeRandom);
  return app;
}
const open = async (parts: SendingParts) => show(await openSendingApp(parts), parts.phone);
function end(app: SendingApp): void {
  expect(() => app.end()).toThrow(Killed);
  mockApp = null;
}
async function press(which: 'newer' | 'older' | 'own' | 'before'): Promise<string | undefined> {
  const lines = await markStructure.find(({ id }) => id === `structure-${which}`)?.run(() => true);
  return lines?.map(({ id, value }) => `${id} ${value}`).join();
}
/** Twenty households of Anna wait, and the page of the checks is open. */
async function twentyWait() {
  const { app, ...parts } = await appWith(20);
  return { app: show(app, parts.phone), parts };
}

/** Every table, index and trigger of a file, as SQLite would make it again. */
const madeOf = ({ all }: Pick<Connection, 'all'>) =>
  all('SELECT type, name, sql FROM sqlite_schema ORDER BY type, name');

/** What `e2e/sync/storage.ts` does on a phone, step by step on the app that sends. */
describe('a file that is marked with another structure', () => {
  it('as a newer one is neither written in nor sent from, and keeps all for the app that knows it', async () => {
    const { app, parts } = await twentyWait();
    const { phone, server } = parts;
    const asItWas = phone.twin();
    expect(await press('newer')).toBe(`structure ${OWN} to ${OWN + 1}`);
    end(app);

    const before = phone.disk.look();
    const next = await open(parts);
    expect(next.store.state().protection).toBe('newer');
    expect(await press('own')).toBe('structure nobody');
    await next.triggers.syncNow();
    await next.pass(2 * HOUR);
    expect(server.requests).toEqual([]);
    end(next);
    expect(phone.disk.look()).toEqual(before);

    const knowing = await open({ ...parts, phone: asItWas });
    expect(await knowing.records().countByState()).toMatchObject({ saved: 0, received: 20 });
    expect(server.stored.size).toBe(20);
  });

  it('as an older one is changed in vain and put back, and its households go all the same', async () => {
    const { app, parts } = await twentyWait();
    const { phone, server } = parts;
    expect(await press('older')).toBe(`structure ${OWN} to ${OWN - 1}`);
    end(app);

    const next = await open(parts);
    expect(await next.records().verifyAllHashes()).toEqual({ looked: 20, wrong: [] });
    expect(await next.records().countByState()).toMatchObject({ saved: 0, received: 20 });
    expect(server.stored.size).toBe(20);
    // Had the change come to its end, the file would have the app's own structure by now.
    expect(await press('own')).toBe(`structure ${OWN - 1} to ${OWN}`);
    expect(Object.keys(phone.disk.look()).filter((name) => name.includes('.pre-v'))).toEqual([]);
    end(next);

    const last = await open(parts);
    expect(await press('own')).toBe(`structure ${OWN} to ${OWN}`);
    expect(await last.records().verifyAllHashes()).toEqual({ looked: 20, wrong: [] });
  });

  it('as the app before has left it is changed at the next start, with all that is in it', async () => {
    const { app, parts } = await twentyWait();
    const { phone, server } = parts;
    await app.triggers.syncNow();
    const connect = cut(server);
    await app.save(20);
    const [counts, list] = [await app.records().countByState(), await app.records().listRecords()];
    expect(counts).toMatchObject({ saved: 20, received: 20 });
    expect(await press('before')).toBe(`structure ${OWN} to ${OWN - 1}`);
    // That is the file of an app that never knew the newest change.
    const older = await openStoreOn(new PhoneFolder(), ANNA, STEPS.slice(0, -1));
    const beside = await openBeside(mockParts as MemberFileParts, ANNA);
    expect(await madeOf(beside)).toEqual(await madeOf(older.member.database));
    await beside.close();
    // A second time there is nothing to take back.
    expect(await press('before')).toBe(`structure ${OWN - 1} to ${OWN - 1}`);
    end(app);

    const next = await open(parts);
    expect(await next.records().verifyAllHashes()).toEqual({ looked: 40, wrong: [] });
    expect(await next.records().countByState()).toEqual(counts);
    expect(await next.records().listRecords()).toEqual(list);
    expect(await press('own')).toBe(`structure ${OWN} to ${OWN}`);
    const own = await openStoreOn(new PhoneFolder(), ANNA);
    const changed = await openBeside(mockParts as MemberFileParts, ANNA);
    expect(await madeOf(changed)).toEqual(await madeOf(own.member.database));
    await changed.close();
    expect(Object.keys(phone.disk.look()).filter((name) => name.includes('.pre-v'))).toEqual([]);

    connect();
    await next.triggers.syncNow();
    expect(await next.records().countByState()).toMatchObject({ saved: 0, received: 40 });
    expect(server.stored.size).toBe(40);
  });
});
