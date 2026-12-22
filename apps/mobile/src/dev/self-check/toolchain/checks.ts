import { ed25519 } from '@noble/curves/ed25519.js';

import { fontFamily } from '@/design-system/tokens';
import { hashOf } from '@/services/record-store/hash';
import { recordBytes } from '@/services/record-store/serialise';
import type { RecordContent } from '@/services/record-store/types';
import { inTransaction, NoCipher, readCipherVersion, unlock } from '@/storage/database';
import { toHex } from '@/storage/hex';
import { isUnreadable, type FileSystem, type Sha256, type Storage } from '@/storage/ports';
import { removeWhole } from '@/storage/whole-file';

import vectors from '../../../../../../data/reference/record-format/vectors/format-1.json';

/**
 * The toolchain check (S01): proves inside a real build that the parts every later stage rests on
 * are really there. The phone's modules are passed in, so the same code is tested without a phone.
 */
export interface ToolchainParts {
  readonly storage: Storage;
  readonly files: FileSystem;
  readonly sha256: Sha256;
  keyStore: {
    set(key: string, value: string): Promise<void>;
    get(key: string): Promise<string | null>;
    remove(key: string): Promise<void>;
  };
  /** Whether the database folder stays out of the phone's backups. */
  isOutOfBackup(): boolean;
  /** The fonts that are linked into the build, by name. */
  fonts(): readonly string[];
}

export type CheckId =
  | 'cipher'
  | 'writer'
  | 'backup'
  | 'hash'
  | 'record'
  | 'signature'
  | 'keystore'
  | 'font'
  | 'network';

export interface CheckResult {
  readonly id: CheckId;
  readonly label: string;
  readonly detail: string;
  readonly ok: boolean;
}

/** FIPS 180-2, appendix B.1. */
const SHA256_MESSAGE = 'abc';
const SHA256_DIGEST = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';

/** RFC 8032, section 7.1, test 3. A published test vector, not a key of this project. */
const ED25519_VECTOR = {
  publicKey: 'fc51cd8e6218a1a38da47ed00230f0580816ed13ba3303ac5deb911548908025',
  message: 'af82',
  signature:
    '6291d657deec24024827e69c3abe01a30ce548a284743a445e3680d7db5ac3ac' +
    '18ff9b538d16f290ae67f760984dc6594a7c15e9716ed28dc027beceea1ec40a',
} as const;

const KEY_STORE_KEY = 'toolchain-check';

export function hexToBytes(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

function asciiBytes(text: string): Uint8Array {
  return Uint8Array.from(text, (character) => character.charCodeAt(0));
}

async function checkCipher(parts: ToolchainParts): Promise<CheckResult> {
  const base = { id: 'cipher', label: 'Database cipher' } as const;
  try {
    return { ...base, detail: await readCipherVersion(parts.storage), ok: true };
  } catch (error) {
    return { ...base, detail: error instanceof NoCipher ? 'no cipher' : 'error', ok: false };
  }
}

/** A database of its own beside the members', made and removed here. It holds one number. */
const WRITER_FILE = 'toolchain-check.db';
const WRITER_KEY = '5a'.repeat(32);

/**
 * What the store rests on and only a real build can show: the key reaches the connection that
 * writes, every commit is flushed, and without the key the same file does not open (ADR-0024).
 */
async function checkWriter(parts: ToolchainParts): Promise<CheckResult> {
  const base = { id: 'writer', label: 'Database writer' } as const;
  const { storage, files } = parts;
  async function look(key: string | null): Promise<string> {
    const connection = await storage.open(WRITER_FILE);
    try {
      if (key !== null) await unlock(connection, key);
      const rows = await connection.all('SELECT n FROM one');
      return `${rows.length} row`;
    } catch (error) {
      return isUnreadable(error) ? 'closed' : 'error';
    } finally {
      await connection.close();
    }
  }
  try {
    files.prepare();
    removeWhole(files, WRITER_FILE);
    const connection = await storage.open(WRITER_FILE);
    await unlock(connection, WRITER_KEY);
    await connection.run('PRAGMA journal_mode = WAL');
    await inTransaction(connection, async ({ run }) => {
      await run('CREATE TABLE one (n INTEGER)');
      await run('INSERT INTO one VALUES (1)');
    });
    await connection.close();
    const seen = [await look(WRITER_KEY), await look(null)].join(', without the key ');
    return { ...base, detail: seen, ok: seen === '1 row, without the key closed' };
  } catch {
    return { ...base, detail: 'error', ok: false };
  } finally {
    try {
      removeWhole(files, WRITER_FILE);
    } catch {
      // The line says it already, and the other lines still have to come.
    }
  }
}

function checkBackup(parts: ToolchainParts): CheckResult {
  const base = { id: 'backup', label: 'Backup' } as const;
  try {
    const isOut = parts.isOutOfBackup();
    return { ...base, detail: isOut ? 'left out' : 'would hold the records', ok: isOut };
  } catch {
    return { ...base, detail: 'error', ok: false };
  }
}

async function checkHash(parts: ToolchainParts): Promise<CheckResult> {
  const base = { id: 'hash', label: 'SHA-256' } as const;
  try {
    const digest = toHex(await parts.sha256(asciiBytes(SHA256_MESSAGE)));
    return { ...base, detail: digest.slice(0, 8), ok: digest === SHA256_DIGEST };
  } catch {
    return { ...base, detail: 'error', ok: false };
  }
}

/** The phone's engine brings its own Unicode tables, so it writes the shared vectors itself. */
async function checkRecordBytes(parts: ToolchainParts): Promise<CheckResult> {
  const base = { id: 'record', label: 'Record bytes' } as const;
  let right = 0;
  try {
    for (const { content, hash } of vectors) {
      const bytes = recordBytes(content as unknown as RecordContent);
      if ((await hashOf(parts.sha256, bytes)) === hash) right += 1;
    }
  } catch {
    return { ...base, detail: `error after ${right}`, ok: false };
  }
  const detail = `${right} of ${vectors.length}`;
  return { ...base, detail, ok: right > 0 && right === vectors.length };
}

/** The right signature must pass and a changed message must fail; one without the other proves nothing. */
function checkSignature(): CheckResult {
  const base = { id: 'signature', label: 'Ed25519' } as const;
  try {
    const signature = hexToBytes(ED25519_VECTOR.signature);
    const publicKey = hexToBytes(ED25519_VECTOR.publicKey);
    const accepted = ed25519.verify(signature, hexToBytes(ED25519_VECTOR.message), publicKey);
    const refused = !ed25519.verify(signature, hexToBytes('af83'), publicKey);
    return { ...base, detail: 'RFC 8032 test 3', ok: accepted && refused };
  } catch {
    return { ...base, detail: 'error', ok: false };
  }
}

async function checkKeyStore(parts: ToolchainParts): Promise<CheckResult> {
  const base = { id: 'keystore', label: 'Key store' } as const;
  try {
    const written = `written-${Date.now()}`;
    await parts.keyStore.set(KEY_STORE_KEY, written);
    const read = await parts.keyStore.get(KEY_STORE_KEY);
    await parts.keyStore.remove(KEY_STORE_KEY);
    return { ...base, detail: 'write and read', ok: read === written };
  } catch {
    return { ...base, detail: 'error', ok: false };
  }
}

/** Without its own fonts the app still opens, in the phone's font; this line says so. */
function checkFonts(parts: ToolchainParts): CheckResult {
  const base = { id: 'font', label: 'Fonts' } as const;
  try {
    const linked = parts.fonts();
    const lacking = Object.values(fontFamily).filter((name) => !linked.includes(name));
    return { ...base, detail: lacking.join(', ') || 'both linked', ok: lacking.length === 0 };
  } catch {
    return { ...base, detail: 'error', ok: false };
  }
}

export async function runToolchainChecks(parts: ToolchainParts): Promise<CheckResult[]> {
  return [
    await checkCipher(parts),
    await checkWriter(parts),
    checkBackup(parts),
    await checkHash(parts),
    await checkRecordBytes(parts),
    checkSignature(),
    await checkKeyStore(parts),
    checkFonts(parts),
  ];
}

/** The network line is live: `connected` is what the phone last reported, null before it has. */
export function describeNetwork(connected: boolean | null): CheckResult {
  return {
    id: 'network',
    label: 'Network',
    detail: connected === null ? 'unknown' : connected ? 'on' : 'off',
    ok: connected !== null,
  };
}

export function formatCheck(result: CheckResult): string {
  return `${result.label}: ${result.detail}: ${result.ok ? 'ok' : 'failed'}`;
}
