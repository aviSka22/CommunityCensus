/**
 * Saves households one after another until it is killed: the other half of kill.test.ts.
 *
 *   node --import src/storage/node/typescript.mjs save-until-killed.ts <folder> <keys as JSON>
 */
import { writeSync } from 'node:fs';

import { PhoneFolder } from '@/storage/node/phone';

import { finalOf, openStoreOn, PLACE } from './testing';

const [, , folder = '', keys = '{}'] = process.argv;
const STANDARD_OUTPUT = 1;
const say = (line: string) => writeSync(STANDARD_OUTPUT, `${line}\n`);

const phone = new PhoneFolder(folder);
for (const [name, key] of Object.entries(JSON.parse(keys) as Record<string, string>)) {
  phone.keys.set(name, key);
}
const { store } = await openStoreOn(phone);
for (;;) {
  const { recordId } = await store.createDraft(1, 'meeting');
  await store.putPlace(recordId, PLACE);
  const personId = await store.addPerson(recordId);
  say(`saving ${recordId}`);
  const answers = { head_name: 'ಎನ್. ಮಹೇಶ', mobile: '0766769243' };
  const { hash } = await store.save(recordId, finalOf(answers, { [personId]: { name: 'ಮಹೇಶ' } }));
  say(`saved ${recordId} ${hash}`);
}
