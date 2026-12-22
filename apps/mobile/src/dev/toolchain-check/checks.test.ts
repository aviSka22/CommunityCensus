import { createHash } from 'node:crypto';

import {
  describeNetwork,
  formatCheck,
  hexToBytes,
  runToolchainChecks,
  type ToolchainParts,
} from './checks';

function workingParts(): ToolchainParts {
  const stored = new Map<string, string>();
  return {
    readCipherVersion: () => Promise.resolve('4.6.1 community'),
    sha256: (bytes) => Promise.resolve(createHash('sha256').update(bytes).digest()),
    keyStore: {
      set: (key, value) => Promise.resolve(void stored.set(key, value)),
      get: (key) => Promise.resolve(stored.get(key) ?? null),
      remove: (key) => Promise.resolve(void stored.delete(key)),
    },
    fonts: () => ['NotoSansKannada-Regular', 'NotoSansKannada-SemiBold'],
  };
}

async function failing(change: Partial<ToolchainParts>): Promise<string[]> {
  const results = await runToolchainChecks({ ...workingParts(), ...change });
  return results.filter((result) => !result.ok).map((result) => result.id);
}

describe('toolchain check', () => {
  it('reads ok on every line when the parts work', async () => {
    const results = await runToolchainChecks(workingParts());
    expect(results.map(formatCheck)).toEqual([
      'Database cipher: 4.6.1 community: ok',
      'SHA-256: ba7816bf: ok',
      'Ed25519: RFC 8032 test 3: ok',
      'Key store: write and read: ok',
      'Fonts: both linked: ok',
    ]);
  });

  it('fails on a build that lost the cipher', async () => {
    expect(await failing({ readCipherVersion: () => Promise.resolve('') })).toEqual(['cipher']);
  });

  it('fails on a wrong hash', async () => {
    expect(await failing({ sha256: () => Promise.resolve(new Uint8Array(32)) })).toEqual(['hash']);
  });

  it('fails when the key store forgets or answers with an error', async () => {
    const { keyStore } = workingParts();
    expect(await failing({ keyStore: { ...keyStore, get: () => Promise.resolve(null) } })).toEqual([
      'keystore',
    ]);
    expect(
      await failing({ keyStore: { ...keyStore, set: () => Promise.reject(new Error('locked')) } }),
    ).toEqual(['keystore']);
  });

  it('names a font that the build lost', async () => {
    const parts = { ...workingParts(), fonts: () => ['NotoSansKannada-Regular'] };
    const lines = (await runToolchainChecks(parts)).map(formatCheck);
    expect(lines).toContain('Fonts: NotoSansKannada-SemiBold: failed');
  });

  it('leaves nothing behind in the key store', async () => {
    const parts = workingParts();
    await runToolchainChecks(parts);
    expect(await parts.keyStore.get('toolchain-check')).toBeNull();
  });

  it('says whether the phone is connected, and fails until it knows', () => {
    expect(formatCheck(describeNetwork(true))).toBe('Network: on: ok');
    expect(formatCheck(describeNetwork(false))).toBe('Network: off: ok');
    expect(formatCheck(describeNetwork(null))).toBe('Network: unknown: failed');
  });

  it('reads hexadecimal', () => {
    expect(Array.from(hexToBytes('00ff10'))).toEqual([0, 255, 16]);
  });
});
