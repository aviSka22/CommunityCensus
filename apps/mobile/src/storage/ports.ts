/**
 * What the store on the phone needs of the phone. The adapters are in `expo/`, and in `node/` for
 * tests that run on a real SQLite file without a phone. Files are named within the one folder
 * `census-db`; nothing here knows a path.
 */
export type Value = string | number | null | Uint8Array;

export interface Connection {
  /** All rows of one statement. */
  all<Row extends object>(statement: string, ...values: Value[]): Promise<Row[]>;
  /** One statement that gives no rows. */
  run(statement: string, ...values: Value[]): Promise<void>;
  close(): Promise<void>;
}

export interface Storage {
  /** Always a connection of its own, never one that is already open. Fails with `StorageError`. */
  open(name: string): Promise<Connection>;
}

/** A database that is gone when it is closed. */
export const IN_MEMORY = ':memory:';

/**
 * The phone's secure key store. A read that fails throws, and is never the same as "not there":
 * who takes one for the other writes over what is still good.
 */
export interface KeyStore {
  get(name: string): Promise<string | null>;
  set(name: string, value: string): Promise<void>;
}

export interface FileSystem {
  /** Makes the folder, and keeps it out of the phone's own backups before anything is in it. */
  prepare(): void;
  /** On Android also empty when the folder could not be read, which `withIndex` tells apart. */
  names(): readonly string[];
  size(name: string): number;
  /** In one step, and never onto a file that is there. */
  rename(from: string, to: string): void;
  /** Never onto a file that is there. */
  copy(from: string, to: string): Promise<void>;
  create(name: string): void;
  remove(name: string): void;
  /** Tells a good copy from a bad one. */
  checksum(name: string): string;
  freeBytes(): number;
}

/** A database that comes with the app itself. */
export interface CarriedFile {
  /** Another one for every other content. */
  readonly mark: string;
  /** Puts a copy of it into the folder, under a name that is free there. */
  copyTo(name: string): Promise<void>;
}

export interface Clock {
  now(): Date;
}

export interface Random {
  /** A version 4 UUID from the system's secure source. */
  uuid(): string;
  /** From the same source. */
  bytes(count: number): Uint8Array;
}

export type Sha256 = (bytes: Uint8Array) => Promise<Uint8Array>;

/**
 * `unreadable`: SQLite says "not a database" or "corrupt". Only this ever sets a file aside
 * (PA-51). `full`: the phone has no space left. `failed`: everything else.
 */
export type Trouble = 'unreadable' | 'full' | 'failed';

const FULL = 13;
const UNREADABLE = [11, 26];

/** Holds SQLite's number and never its words, which can name a value. */
export class StorageError extends Error {
  readonly trouble: Trouble;
  readonly code: number | null;

  constructor(code: number | null) {
    const primary = code === null ? null : code & 0xff;
    const trouble =
      primary === FULL ? 'full' : UNREADABLE.includes(primary ?? 0) ? 'unreadable' : 'failed';
    super(`storage ${trouble}, SQLite code ${code}`);
    this.name = 'StorageError';
    this.trouble = trouble;
    this.code = code;
  }
}

export const isUnreadable = (error: unknown): boolean =>
  error instanceof StorageError && error.trouble === 'unreadable';
