/** Whatever comes, in whatever order: no household is lost, doubled, or called sent and is not. */
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import test from 'node:test';

import { inTurns } from '../runner/in-turns';
import { batchesIn, failedReceiptsIn } from '../runner/phone';
import { ACTS, KINDS, takeWalk, Walk } from '../runner/walk';

const RUNS = 500;
const AT_ONCE = 8;
/** WALK_SEED=<what a failure says> takes that one walk again. */
const ALONE = process.env['WALK_SEED'];
const SEEDS =
  ALONE === undefined ? Array.from({ length: RUNS }, (_, run) => run + 1) : [Number(ALONE)];

/** The steps of a walk, a tenth of them each. Most troubles meet in a short one already. */
const LENGTHS = [20, 20, 40, 40, 60, 60, 80, 100, 140, 200];
const lengthOf = (seed: number) => LENGTHS[seed % LENGTHS.length] ?? 0;

/** A phone runs one app. Two at once would show a walk faults that no phone can have. */
test('nothing of an app that was ended reaches the one after it', async (t) => {
  const walk = await Walk.begin();
  const { phone } = walk;
  /** The app that was started after the last end, as it stood when all was looked at. */
  let next: unknown = null;
  const { look } = Walk.prototype;
  t.mock.method(walk, 'look', () => {
    next = phone.app.engine;
    return look.call(walk);
  });
  for (let steps = 0, kills = -1; kills < walk.kills; steps += 1) {
    kills = walk.kills;
    await ACTS.save({ kind: 'save', household: 0 }, walk);
    // Its run is under way, and the restart waits for it. The end comes before each step of both.
    walk.endsAfter(steps);
    await walk.take(() => ACTS.restart({ kind: 'restart' }, walk));
    walk.endsAfter(Infinity);
    for (let turns = 0; turns < 100; turns += 1) await new Promise(setImmediate);
    if (walk.kills > kills) assert.equal(phone.app.engine, next, `ended before step ${steps + 1}`);
    await phone.quiet();
  }
  assert.ok(walk.kills > 20, `${walk.kills} ends`);
  await phone.close();
});

test('random-faults-edits', async (t) => {
  /** What the walks have come by. A trouble that none has met is not proved to be harmless. */
  const met = {
    ...{ steps: 0, kills: 0, received: 0, held: 0, changesNotSent: 0, stuck: 0 },
    ...{ onSession: 0, onCredential: 0, failedReceipts: 0, savesCutOff: 0 },
  };
  await inTurns(SEEDS.length, AT_ONCE, async (number) => {
    const seed = SEEDS[number] ?? 0;
    const walk = await takeWalk(seed, lengthOf(seed), KINDS, ACTS);
    const { phone, members, kills, stuck, cutOff } = walk;
    met.steps += lengthOf(seed);
    met.kills += kills;
    met.stuck += stuck;
    met.savesCutOff += cutOff;
    for (const member of members) {
      const { records } = await phone.rows(member);
      met.changesNotSent += records.filter((one) => one['change_not_sent'] === 1).length;
      met.received += records.filter(({ state }) => state === 'received').length;
      met.held += records.filter(({ state }) => state === 'held').length;
    }
    met.failedReceipts += failedReceiptsIn(phone.exchanges).reduce((sum, one) => sum + one, 0);
    for (const { on } of batchesIn(phone.exchanges)) {
      if (on === 'session') met.onSession += 1;
      else met.onCredential += 1;
    }
    await phone.close();
    // What five hundred phones leave would fill the disk that they are on.
    rmSync(phone.folder.folder, { recursive: true });
  });
  t.diagnostic(JSON.stringify(met));
  if (ALONE === undefined) assert.ok(Math.min(...Object.values(met)) > 0);
});
