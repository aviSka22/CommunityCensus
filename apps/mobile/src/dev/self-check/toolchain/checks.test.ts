/** @jest-environment node */
import { nodeSha256 } from '@/storage/node';
import { PhoneFolder } from '@/storage/node/phone';
import { StorageError } from '@/storage/ports';

import {
  describeNetwork,
  formatCheck,
  hexToBytes,
  runToolchainChecks,
  type ToolchainParts,
} from './checks';

function workingParts(): ToolchainParts {
  const stored = new Map<string, string>();
  const { storage, files } = new PhoneFolder().parts();
  return {
    storage,
    files,
    isOutOfBackup: () => true,
    sha256: nodeSha256,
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
      'Database cipher: stand-in of the tests: ok',
      'Database writer: 1 row, without the key closed: ok',
      'Backup: left out: ok',
      'SHA-256: ba7816bf: ok',
      'Record bytes: 40 of 40: ok',
      'Ed25519: RFC 8032 test 3: ok',
      'Key store: write and read: ok',
      'Fonts: both linked: ok',
    ]);
  });

  it('fails on a build that lost the cipher', async () => {
    const phone = new PhoneFolder();
    phone.hasCipher = false;
    const { storage, files } = phone.parts();
    // Without a cipher the key does nothing, and the file opens without it.
    expect(await failing({ storage, files })).toEqual(['cipher', 'writer']);
  });

  it('fails when a commit cannot be written, and when the folder goes into the backup', async () => {
    const phone = new PhoneFolder();
    phone.fault = (step) => {
      if (step.includes('COMMIT')) throw new StorageError(13);
    };
    expect(await failing(phone.parts())).toEqual(['writer']);
    expect(await failing({ isOutOfBackup: () => false })).toEqual(['backup']);
  });

  it('answers on every line where the folder of the databases cannot be read', async () => {
    const { storage, files } = new PhoneFolder().parts();
    const names = () => {
      throw new StorageError(14);
    };
    const parts = { ...workingParts(), storage, files: { ...files, names } };
    const results = await runToolchainChecks(parts);
    expect(results.filter(({ ok }) => !ok).map(formatCheck)).toEqual([
      'Database writer: error: failed',
    ]);
    expect(results).toHaveLength(8);
  });

  it('fails on a wrong hash', async () => {
    expect(await failing({ sha256: () => Promise.resolve(new Uint8Array(32)) })).toEqual([
      'hash',
      'record',
    ]);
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

  it('leaves nothing behind in the key store and in the folder', async () => {
    const parts = workingParts();
    await runToolchainChecks(parts);
    expect(parts.files.names()).toEqual([]);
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
