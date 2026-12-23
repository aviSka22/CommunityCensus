import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { openDeviceIndex } from '../device-index';
import { askingThreeTimes, createDatabaseKeys } from '../key-manager';
import { createMemberFiles, type OpenedMember, type OpenMember } from '../member-files';
import type { RunnerParts, Step } from '../migrations/runner';
import { STEPS } from '../migrations/steps';
import {
  StorageError,
  type CarriedFile,
  type FileSystem,
  type Storage,
  type Value,
} from '../ports';

import { nodeFiles } from './files';
import { memoryKeys, nodeRandom, nodeSha256 } from './index';
import { nodeStorage } from './storage';

/** The app was ended by the system. Nothing that it still wanted to do happens. */
export class Killed extends Error {}

/** What this process made. A folder that it was given stays: the giver opens it again. */
const made = new Set<string>();

function newFolder(from?: string): string {
  const folder = fs.mkdtempSync(join(tmpdir(), 'phone-'));
  made.add(folder);
  if (from !== undefined) fs.cpSync(from, folder, { recursive: true });
  return folder;
}

function removeFolder(folder: string): void {
  if (made.delete(folder)) fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
}

// One run of all tests makes thousands of them, and would fill the disk of who works here. A
// process of its own, like the one that a test kills, has no such hook and removes nothing.
const { afterAll: whenTheFileIsDone } = globalThis as {
  afterAll?: (act: () => void) => void;
};
whenTheFileIsDone?.(() => made.forEach(removeFolder));

/**
 * A phone in a folder of this computer: its files and its key store outlive the app. `fault` hears
 * of every step before it is done, by name, and what it throws is what happens.
 */
export class PhoneFolder {
  folder: string;
  readonly keys = new Map<string, string>();
  freeBytes = 1e12;
  hasCipher = true;
  fault: (step: string) => void = () => undefined;
  /** Whether the next look into the folder fails. Android's library then says that it is empty. */
  cannotList: () => boolean = () => false;
  #isDead = false;

  constructor(folder = newFolder()) {
    this.folder = folder;
  }

  /** Another phone in the same state. */
  twin(): PhoneFolder {
    const twin = new PhoneFolder(newFolder(this.folder));
    for (const [name, value] of this.keys) twin.keys.set(name, value);
    return twin;
  }

  /** Ends the app here: what is on the storage now is what the next start finds. */
  kill(): never {
    const dead = this.folder;
    this.folder = newFolder(dead);
    removeFolder(dead);
    this.#isDead = true;
    throw new Killed();
  }

  /** The app removed and installed again: an iPhone keeps the key store, and no file is left. */
  reinstall(): void {
    this.folder = newFolder();
  }

  #step(step: string): void {
    if (this.#isDead) throw new Killed();
    this.fault(step);
  }

  #files(): FileSystem {
    const files = nodeFiles(this.folder, { freeBytes: () => this.freeBytes });
    return {
      ...files,
      names: () => (this.cannotList() ? [] : files.names()),
      rename: (from, to) => (this.#step(`rename ${from} ${to}`), files.rename(from, to)),
      copy: async (from, to) => (this.#step(`copy ${from} ${to}`), files.copy(from, to)),
      create: (name) => (this.#step(`create ${name}`), files.create(name)),
      remove: (name) => (this.#step(`remove ${name}`), files.remove(name)),
    };
  }

  #storage(): Storage {
    const storage = nodeStorage(this.folder, { cipher: this.hasCipher });
    return {
      open: async (name) => {
        this.#step(`open ${name}`);
        const { all, run, close } = await storage.open(name);
        const step = (statement: string) => this.#step(`${name}: ${statement}`);
        return {
          all: async <Row extends object>(statement: string, ...values: Value[]) => {
            step(statement);
            return all<Row>(statement, ...values);
          },
          run: async (statement, ...values) => {
            step(statement);
            return run(statement, ...values);
          },
          close: async () => {
            step('close');
            return close();
          },
        };
      },
    };
  }

  /** What opens a file by its name, for a test that looks at one directly. */
  parts(steps: readonly Step[] = STEPS): RunnerParts {
    this.#isDead = false;
    return { storage: this.#storage(), files: this.#files(), sha256: nodeSha256, steps };
  }

  /** A database that comes with the app: here a file of this computer. */
  carrying(path: string): CarriedFile {
    return {
      mark: createHash('md5').update(fs.readFileSync(path)).digest('hex'),
      copyTo: async (name) => {
        this.#step(`bring ${name}`);
        await fs.promises.copyFile(path, this.path(name), fs.constants.COPYFILE_EXCL);
      },
    };
  }

  /** Starts the app, up to where a member's file can be opened. */
  async start(steps: readonly Step[] = STEPS) {
    const parts = this.parts(steps);
    const { storage, files } = parts;
    files.prepare();
    const index = await openDeviceIndex(storage, files);
    const store = memoryKeys(this.keys);
    const keys = createDatabaseKeys(
      askingThreeTimes(
        {
          get: async (name) => (this.#step(`key? ${name}`), store.get(name)),
          set: async (name, value) => (this.#step(`key! ${name}`), store.set(name, value)),
        },
        () => Promise.resolve(),
      ),
      nodeRandom,
    );
    return { index, members: createMemberFiles({ ...parts, keys, index }) };
  }

  /** What stands in the folder, with a checksum of each file. SQLite rebuilds a `-shm` file. */
  look(): Record<string, string> {
    const files = nodeFiles(this.folder);
    const names = files.names().filter((name) => !name.endsWith('-shm'));
    return Object.fromEntries(names.map((name) => [name, files.checksum(name)]));
  }

  path(name: string): string {
    return join(this.folder, name);
  }
}

/** Fails every matching step with one of SQLite's results. 10 is an I/O error, 13 a full phone. */
export const failing =
  (step: RegExp, code = 10) =>
  (now: string) => {
    if (step.test(now)) throw new StorageError(code);
  };

export function mustBeOpen(opened: OpenedMember): OpenMember {
  if (typeof opened === 'string') throw new Error(`The file did not open: ${opened}.`);
  return opened;
}
