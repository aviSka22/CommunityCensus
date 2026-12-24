/** @jest-environment node */
import { appOn, fillUpTo, HERE } from '@/services/collection/testing';
import { ANNA } from '@/services/record-store/testing';
import { createDatabaseKeys } from '@/storage/key-manager';
import { memoryKeys, nodeRandom } from '@/storage/node';
import { PhoneFolder } from '@/storage/node/phone';

import { MARKER, searchForMarker, type MemberFileParts } from './search';

import { MARKER as TYPED } from '../../../e2e/form/given';

let mockApp: Awaited<ReturnType<typeof appOn>> | null = null;
const mockParts: { -readonly [Part in keyof MemberFileParts]?: MemberFileParts[Part] } = {};
jest.mock('@/services/local-store', () => ({
  localStore: { records: () => mockApp?.store ?? null },
}));
jest.mock('./toolchain/phone-parts', () => ({
  get memberFileParts() {
    return mockParts;
  },
}));

/** The same app, with another connection to its files as the page of the test build makes one. */
async function appWithSearch(phone: PhoneFolder) {
  mockApp = await appOn(phone, ANNA);
  mockParts.storage = phone.parts().storage;
  mockParts.keys = createDatabaseKeys(memoryKeys(phone.keys), nodeRandom);
  return mockApp;
}
const search = async () =>
  Object.fromEntries((await searchForMarker.run(() => true)).map(({ id, value }) => [id, value]));

describe('the search for the family that did not agree', () => {
  it('finds each of the two words while the form stands, and nothing after the No', async () => {
    const [name = '', mobile = ''] = MARKER;
    expect(TYPED).toEqual({ name, mobile });
    const app = await appWithSearch(new PhoneFolder());
    expect(await search()).toMatchObject({ 'search-hits': '0' });
    for (const [code, typed] of [
      ['head_name', name],
      ['mobile', mobile],
    ] as const) {
      await fillUpTo(app, 'household');
      app.flow.answer(code, typed);
      await app.flow.tryAgain();
      // In the unfinished household, and in its line for the search for a family twice (S15).
      expect(await search()).toMatchObject({ 'search-hits': '2' });
      app.flow.back();
      while (app.flow.state().page !== 'place') await new Promise(setImmediate);
      app.flow.back();
      while (app.flow.state().page !== 'consent') await new Promise(setImmediate);
      app.flow.answer('consent_count', 'no');
      await app.flow.next();
      await app.flow.decline(HERE.id);
      expect(app.flow.state()).toMatchObject({ stage: 'closed', isDeclined: true });
      expect(await search()).toMatchObject({ 'search-hits': '0' });
      await app.flow.close();
    }
  });

  it('looks into every column, and into the bytes of a saved household', async () => {
    const app = await appWithSearch(new PhoneFolder());
    await fillUpTo(app, 'household');
    app.flow.answer('head_name', MARKER[0] ?? '');
    await fillUpTo(app, 'review');
    // Filling in gives the head the name of the fixture again.
    app.flow.change('household', 'head_name');
    app.flow.answer('head_name', MARKER[0] ?? '');
    await app.flow.next();
    await app.flow.save();
    expect(app.flow.state().stage).toBe('saved');
    expect(await app.store.listDrafts()).toEqual([]);
    const { 'search-columns': columns, 'search-hits': hits } = await search();
    expect(Number(hits)).toBeGreaterThan(0);
    const connection = await mockParts.storage?.open(`member-${ANNA}.db`);
    const key = await mockParts.keys?.find(ANNA, 1);
    await connection?.run(`PRAGMA key = "x'${key}'"`);
    const tables = await connection?.all<{ columns: number }>(
      "SELECT count(*) AS columns FROM sqlite_schema AS s, pragma_table_info(s.name) WHERE s.type = 'table'",
    );
    await connection?.close();
    expect(Number(columns)).toBe(tables?.[0]?.columns);
    expect(Number(columns)).toBeGreaterThan(20);
  });

  it('fails where there is no key, and says so where nobody is signed in', async () => {
    await appWithSearch(new PhoneFolder());
    mockParts.keys = { find: () => Promise.resolve(null) };
    await expect(search()).rejects.toThrow(/no key/);
    mockApp = null;
    expect(await search()).toEqual({ 'search-stopped': 'nobody' });
  });
});
