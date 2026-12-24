/** Whatever comes, in whatever order: no household is lost, doubled, or called sent and is not. */
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import test from 'node:test';

import { inTurns } from '../runner/in-turns';
import { batchesIn } from '../runner/phone';
import { ACTS, KINDS, takeWalk } from '../runner/walk';

const RUNS = 500;
const AT_ONCE = 8;
/** WALK_SEED=<what a failure says> takes that one walk again. */
const ALONE = process.env['WALK_SEED'];
const SEEDS =
  ALONE === undefined ? Array.from({ length: RUNS }, (_, run) => run + 1) : [Number(ALONE)];

/** The steps of a walk, a tenth of them each. Most troubles meet in a short one already. */
const LENGTHS = [20, 20, 40, 40, 60, 60, 80, 100, 140, 200];
const lengthOf = (seed: number) => LENGTHS[seed % LENGTHS.length] ?? 0;

test('random-faults-edits', async (t) => {
  /** What the walks have come by. A trouble that none has met is not proved to be harmless. */
  const met = {
    ...{ steps: 0, kills: 0, received: 0, held: 0, changesNotSent: 0, stuck: 0 },
    ...{ onSession: 0, onCredential: 0, failedReceipts: 0 },
  };
  await inTurns(SEEDS.length, AT_ONCE, async (number) => {
    const seed = SEEDS[number] ?? 0;
    const { phone, members, kills } = await takeWalk(seed, lengthOf(seed), KINDS, ACTS);
    met.steps += lengthOf(seed);
    met.kills += kills;
    for (const member of members) {
      const { records, status } = await phone.rows(member);
      met.changesNotSent += records.filter((one) => one['change_not_sent'] === 1).length;
      met.failedReceipts += Number(status['failed_receipts'] ?? 0);
      met.received += records.filter(({ state }) => state === 'received').length;
      met.held += records.filter(({ state }) => state === 'held').length;
    }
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
