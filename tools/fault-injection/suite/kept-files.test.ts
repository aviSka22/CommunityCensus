/** A file that would not open was set aside (PA-47). It is sent from once it opens, and only then. */
import assert from 'node:assert/strict';
import test from 'node:test';

import { keptName } from '@/storage/member-files';
import { nodeStorage } from '@/storage/node';

import { HOUSEHOLDS_20, seededHouseholds } from '../runner/households';
import { batchesIn, TestPhone } from '../runner/phone';
import { register } from '../runner/register';

/** Twenty households are in a file whose key the phone has lost, and five in the one after it. */
async function phoneWithKept() {
  const phone = await TestPhone.with(HOUSEHOLDS_20);
  const { memberId, device } = phone.app;
  const kept = phone.saved;
  const { keys } = phone.folder;
  const name = `dbkey.${memberId}`;
  const key = keys.get(name) ?? '';
  await phone.close();
  keys.delete(name);
  await phone.start({ isSetAside: true });
  await phone.save(seededHouseholds(20, 5));
  const current = phone.saved.slice(kept.length);
  await phone.close();
  const file = { name: keptName(memberId, 1), key };
  return { phone, deviceId: device.id, kept, current, file, findKey: () => keys.set(name, key) };
}
const askedFor = (phone: TestPhone) => batchesIn(phone.exchanges).map(({ ids }) => ids);

test('kept-file-reopens', async (t) => {
  await t.test('and all in it is as it was', async () => {
    const { phone, kept, current, findKey } = await phoneWithKept();
    findKey();
    await phone.start();
    await phone.sendsTheRest({ received: 25 });
    assert.deepEqual(askedFor(phone), [current, kept]);
    assert.equal(phone.exchanges.length, 2);
    await phone.sync();
    assert.equal(phone.exchanges.length, 2);
  });

  await t.test('and one household in it is damaged', async () => {
    const { phone, deviceId, kept, current, file, findKey } = await phoneWithKept();
    const bad = kept[7] ?? '';
    const raw = await nodeStorage(phone.folder.folder).open(file.name);
    await raw.run(`PRAGMA key = "x'${file.key}'"`);
    await raw.run('DROP TRIGGER revision_never_updated');
    await raw.run("UPDATE revision SET bytes = x'7b7d' WHERE record_id = ?", bad);
    await raw.close();
    findKey();
    await phone.start();
    for (let run = 0; run < 3; run += 1) await phone.sync();
    assert.deepEqual(askedFor(phone), [current, kept.filter((id) => id !== bad)]);

    const records = await phone.records();
    assert.deepEqual(
      records.filter(({ state }) => state !== 'received').map(({ id, state }) => [id, state]),
      [[bad, 'saved']],
    );
    assert.deepEqual(await register.compare(deviceId, records), { stored: 24, problems: [] });
  });
});

test('kept-file-closed', async () => {
  const { phone, current, file, findKey } = await phoneWithKept();
  const itsFiles = () =>
    Object.entries(phone.folder.look()).filter(([name]) => name.startsWith(file.name));
  const before = itsFiles();
  assert.ok(before.length > 0);
  await phone.start();
  for (let run = 0; run < 3; run += 1) await phone.sync();
  assert.deepEqual(askedFor(phone), [current]);
  assert.equal(phone.app.engine.status().waiting, 20);
  await phone.close();
  assert.deepEqual(itsFiles(), before);

  // Nothing in it was ever lost.
  findKey();
  await phone.start();
  await phone.sendsTheRest({ received: 20 });
});
