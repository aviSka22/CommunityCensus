/**
 * The flow `home-count` on the whole app, step by step from the files that Maestro runs. The sending
 * to a real server, and an app that is ended, are left to the phone.
 */
import path from 'node:path';

import { ANNA, Phone } from '@/dev/phone';
import { choose } from '@/dev/render';
import { censusFor, connect, loadPages, running, signInOn } from '@/dev/whole-app';

import type { Flow } from '../form/household';
import { phoneWithTheApp } from '../on-the-app';
import { playerOn } from '../player';

import { changeTheNewest, counts, save } from './home-count';

const mockWhole = () => jest.requireActual<typeof import('@/dev/whole-app')>('@/dev/whole-app');
jest.mock('@/services/auth', () => mockWhole().auth);
jest.mock('@/services/local-store', () => mockWhole().localStore);
jest.mock('@/services/collection/app-form', () => mockWhole().appForm);
jest.mock('@/services/places/app-places', () => mockWhole().appPlaces);
jest.mock('@/services/sending', () => mockWhole().sending);
jest.mock('@/services/own-entries', () => mockWhole().ownEntries);
jest.mock('expo-network', () => mockWhole().network);
// What needs a phone. The other lines of the self-check screen are the real ones.
jest.mock('@/dev/self-check/toolchain/phone-parts', () => mockWhole().phoneParts);
jest.mock('@/dev/self-check/toolchain/checks', () => ({
  ...jest.requireActual<object>('@/dev/self-check/toolchain/checks'),
  runToolchainChecks: () => Promise.resolve([{ id: 'cipher', label: '', detail: '', ok: true }]),
}));
loadPages('(dev)/_layout.tsx', '(dev)/self-check.tsx', '(dev)/fill.tsx');

const ANNA_ID = '5f0c9b52-8a6b-4f3e-9d0f-2f6f3f0a1b01';

it('Home counts what the database holds, after three saves, a restart, a change and a sync', async () => {
  jest.spyOn(console, 'info').mockImplementation(() => undefined);
  choose({ language: 'en', languageChosen: 'yes' });
  const phone = new Phone();
  // As the emulator has none.
  phone.ownLock.hasLock = false;
  await signInOn(phone, ANNA_ID, ANNA, { device_id: ANNA_ID });
  const census = censusFor(phone, ANNA_ID);
  const pictures: string[] = [];
  const played = phoneWithTheApp(phone, pictures, 'Android', census.keys);
  const play = playerOn(played);
  const run = async (...flows: readonly Flow[]) => {
    for (const { file, env } of flows) {
      await play(path.join(__dirname, file), { APP_ID: 'org.example.app', ...env });
    }
  };
  const revisions = async () => {
    const records = (await running.store.records()?.listRecords()) ?? [];
    return records.map(({ latestRev }) => latestRev);
  };

  // As in the job: no road leads to the server, also in the moment before the phone knows it.
  phone.census = null;
  played.airplane(true);
  await run(...save(3), counts(3, 0));
  await played.stop();
  await run(counts(3, 0));
  await run(...changeTheNewest, counts(3, 0));
  expect(await revisions()).toEqual([2, 1, 1]);
  expect(census.stored.size).toBe(0);
  phone.census = census;
  await connect(true);
  await run({ file: 'sync-now.yaml' }, counts(0, 3));
  expect(await revisions()).toEqual([2, 1, 1]);
  expect([...census.stored.values()].map(({ rev }) => rev).sort()).toEqual([1, 1, 2]);
  expect(pictures).toEqual([
    ...['counts-3-waiting', 'counts-3-waiting', 'record-on-this-phone'],
    ...['counts-3-waiting', 'counts-0-waiting'],
  ]);
}, 180_000);
