/**
 * Fills in forms and takes them off the phone again until it is killed: the other half of
 * draft-erase-kill.test.ts. It says which one it is about to take, and in which way.
 *
 *   node --import src/storage/node/typescript.mjs erase-until-killed.ts <folder> <keys as JSON>
 */
import { writeSync } from 'node:fs';

import { PhoneFolder } from '@/storage/node/phone';

import { openStoreOn, PLACE } from './testing';

const [, , folder = '', keys = '{}'] = process.argv;
const phone = new PhoneFolder(folder);
for (const [name, key] of Object.entries(JSON.parse(keys) as Record<string, string>)) {
  phone.keys.set(name, key);
}
const { store } = await openStoreOn(phone);
const TAKES = {
  decline: (id: string) => store.decline(id, PLACE.village_id),
  discard: (id: string) => store.discardDraft(id),
  empty: (id: string) => store.eraseEmptyDraft(id),
};

for (;;) {
  for (const [way, take] of Object.entries(TAKES)) {
    const { recordId } = await store.createDraft(1, 'meeting');
    // Whatever a family says here holds its own ID, so that a piece of it is known by that.
    for (let answer = 1; way !== 'empty' && answer <= 6; answer += 1) {
      await store.putAnswer(recordId, null, `question_${answer % 3}`, recordId.repeat(answer * 4));
    }
    writeSync(1, `${way} ${recordId}\n`);
    await take(recordId);
    writeSync(1, `done ${recordId}\n`);
  }
}
