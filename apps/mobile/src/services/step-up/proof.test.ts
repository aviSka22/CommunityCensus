/** @jest-environment node */
import { nodeSha256 } from '@/storage/node';

import { proofOf, textUnderProof } from './proof';

import { vectors } from '../../../../../data/reference/step-up/vectors.json';

it.each(vectors)('$name: $shows', async ({ phone_holds, nonce, text, proof, ...sent }) => {
  expect(await textUnderProof(nonce, sent, nodeSha256)).toBe(text);
  expect(await proofOf(phone_holds, nonce, sent, nodeSha256)).toBe(proof);
});

it('there are examples, and each has a proof of its own', () => {
  expect(vectors.length).toBeGreaterThan(10);
  expect(new Set(vectors.map(({ proof }) => proof)).size).toBe(vectors.length);
});

it('nothing is made with a secret that cannot be read', async () => {
  const sent = { method: 'POST', path: '/v1/step-up/probe', body: '' };
  await expect(proofOf('no base64!', 'n', sent, nodeSha256)).rejects.toThrow('cannot be read');
});
