/** @jest-environment node */
import { gunzipSync } from 'node:zlib';

import { nodeRandom } from '@/storage/node';

import { toBase64 } from './base64';
import { BATCH, BATCH_BYTES, createBatchSize, gzip } from './batching';

/** What the server takes, before it unpacks a body and after (server/app/modules/sync/routes.py). */
const SERVER_TAKES = 6 * 1024 * 1024;

describe('how many households a request holds', () => {
  it('goes down to one while requests take too long, and up again with the answers', () => {
    const size = createBatchSize();
    const seen = [size.now()];
    const step = (what: 'shrink' | 'grow') => {
      size[what]();
      seen.push(size.now());
    };
    for (let time = 0; time < 5; time += 1) step('shrink');
    expect(seen).toEqual([20, 10, 5, 2, 1, 1]);
    seen.length = 0;
    for (let time = 0; time < 5; time += 1) step('grow');
    expect(seen).toEqual([2, 5, 10, 20, 20]);
  });

  it.each([
    [undefined, 20],
    [5, 5],
    [19, 10],
    [500, 20],
    [0, 1],
    [-3, 1],
    [NaN, 1],
  ])('begins again from what was noted: %s is %i', (noted, now) => {
    expect(createBatchSize(noted).now()).toBe(now);
  });
});

it('fills no request beyond what the server takes, however large the households are', () => {
  const each = Math.floor(BATCH_BYTES / BATCH);
  const item = {
    record_id: nodeRandom.uuid(),
    rev: 999,
    payload_hash: 'a'.repeat(64),
    payload: toBase64(new Uint8Array(each)),
  };
  const body = JSON.stringify({ items: Array.from({ length: BATCH }, () => item) });
  expect(body.length).toBeLessThan(SERVER_TAKES);
  expect(body.length).toBeGreaterThan(0.9 * SERVER_TAKES);
});

describe('a packed body', () => {
  it.each(['', 'a', '{"items":[]}', 'ಶಿವಕುಮಾರ ಮತ್ತು ಲಕ್ಷ್ಮಮ್ಮ', 'household '.repeat(20_000)])(
    'is unpacked by another program to the very same: %#',
    (text) => {
      const packed = gzip(text);
      expect(new TextDecoder().decode(gunzipSync(packed))).toBe(text);
    },
  );

  it('is much smaller where it says the same again and again', () => {
    const text = JSON.stringify(Array.from({ length: 20 }, () => ({ payload_hash: 'a1b2c3' })));
    expect(gzip(text).length).toBeLessThan(text.length / 5);
  });
});
