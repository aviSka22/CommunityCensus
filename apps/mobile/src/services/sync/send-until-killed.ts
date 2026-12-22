/**
 * Sends what waits on a phone until nothing does, or until it is killed: the other half of
 * kill.test.ts. It is the app's own sender, in a process that knows nothing of React Native. It
 * says `kept` when it has stored the receipts of a batch, and at the end how the run went.
 *
 *   node --import src/storage/node/typescript.mjs send-until-killed.ts <folder> <Given as JSON>
 */
import { writeSync } from 'node:fs';

import { createClient } from '@/network/client';
import { ANNA, openStoreOn } from '@/services/record-store/testing';
import { PhoneFolder } from '@/storage/node/phone';

import { trustedKeys } from './keys';
import { createSender } from './sender';
import { createTransport } from './transport';

export interface Given {
  /** What the phone's key store holds. */
  readonly keys: Readonly<Record<string, string>>;
  readonly server: string;
  readonly receiptKeys: Parameters<typeof trustedKeys>[0];
}

const [, , folder = '', given = '{}'] = process.argv;
const { keys, server: baseUrl, receiptKeys } = JSON.parse(given) as Given;
const phone = new PhoneFolder(folder);
for (const [name, key] of Object.entries(keys)) phone.keys.set(name, key);
const { store } = await openStoreOn(phone);

const server = createClient({
  baseUrl,
  appVersion: '0.1.0',
  appBuild: '42',
  platform: 'android',
  osVersion: '14',
  credentials: {
    installId: () => 'install-1',
    accessToken: () => `cca_${ANNA}`,
    renew: () => Promise.resolve(null),
  },
  newKey: () => 'key-1',
  fetch: globalThis.fetch,
});
const sender = createSender({
  recordsOf: () => store,
  transport: createTransport({ server, credentialOf: () => Promise.resolve(null) }),
  keys: trustedKeys(receiptKeys),
});
const STANDARD_OUTPUT = 1;
const say = (line: string) => writeSync(STANDARD_OUTPUT, `${line}\n`);
store.subscribe((what) => {
  if (what === 'records') say('kept');
});
say(JSON.stringify(await sender.runOnce(ANNA)));
