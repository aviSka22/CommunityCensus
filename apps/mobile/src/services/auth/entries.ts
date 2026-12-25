import type { KeyStore } from '@/storage/ports';

/** The tokens of a session. What an entry of an earlier build does not hold is not known. */
export interface SessionEntry {
  readonly accessToken: string;
  readonly refreshToken: string;
  /** When they came, on the phone's clock, in milliseconds. */
  readonly givenAt?: number;
  /** For how long the access token was given. */
  readonly lastsSeconds?: number;
  /** The server's time in the same answer. */
  readonly serverTime?: string;
}

/** What the server calls this phone, and the number and the name that the member signed in with. */
export interface DeviceEntry {
  readonly deviceId: string;
  readonly deviceCode: string;
  readonly mobile: string;
  /** Not there in an entry of an earlier build. Null where the server has none either. */
  readonly name?: string | null;
}

/**
 * The app's own PIN, which only a phone without a screen lock needs, and the wrong tries at it
 * (S19). They stand in one entry, so that a new PIN and a count of none come in one step.
 */
export interface PinEntry {
  /** 32 random bytes, in hexadecimal. */
  readonly salt: string;
  /** SHA-256 over the salt and the PIN. The PIN itself stands nowhere. */
  readonly hash: string;
  readonly length: number;
  readonly wrongTries: number;
  /** When the newest of them was, in milliseconds since the phone was started. */
  readonly triedAt: number;
  /** The member signed in with a code because of it, and chooses a new one next. */
  readonly isForgotten: boolean;
}

/**
 * What this phone proves with that its member has just unlocked it (S19). The server holds the same
 * once it was registered, and nobody else does.
 */
export interface StepUpEntry {
  /** 32 random bytes, in base64. */
  readonly secret: string;
  /** Of its registration. The same each time that it is sent. */
  readonly repeatKey: string;
  /**
   * `waiting`: the server has not said that it holds it. `useless`: it never will, and only the
   * next sign-in with a code brings one that it takes.
   */
  readonly standing: 'waiting' | 'registered' | 'useless';
}

interface Held {
  readonly 'member.current': { readonly memberId: string };
  /** Everyone who signed in on this installation: the key store cannot list its own entries. */
  readonly 'members.here': { readonly memberIds: readonly string[] };
  readonly session: SessionEntry;
  readonly device: DeviceEntry;
  /** Lets the member's records go on being sent when the session is over (PA-19). */
  readonly upload: { readonly credential: string };
  readonly pin: PinEntry;
  readonly 'step-up': StepUpEntry;
}
type OfOneMember = 'session' | 'device' | 'upload' | 'pin' | 'step-up';
type Single = Exclude<keyof Held, OfOneMember>;

/**
 * The entries of one installation. Each says which installation wrote it, and one that another
 * wrote is as good as not there: an iPhone keeps them when the app is removed. No entry is ever
 * removed here; signing out takes the tokens away (S19).
 */
export function openEntries(keys: KeyStore, installId: string) {
  async function read<T>(name: string): Promise<T | null> {
    const said = await keys.get(name);
    if (said === null) return null;
    const { by, held } = JSON.parse(said) as { by: string; held: T };
    return by === installId ? held : null;
  }
  const write = (name: string, held: unknown) =>
    keys.set(name, JSON.stringify({ by: installId, held }));

  return {
    read: <K extends Single>(name: K) => read<Held[K]>(name),
    write: <K extends Single>(name: K, held: Held[K]) => write(name, held),
    readOf: <K extends OfOneMember>(name: K, memberId: string) =>
      read<Held[K]>(`${name}.${memberId}`),
    writeOf: <K extends OfOneMember>(name: K, memberId: string, held: Held[K]) =>
      write(`${name}.${memberId}`, held),
  };
}

export type Entries = ReturnType<typeof openEntries>;

/** The one entry that names the installation itself. */
export const INSTALL_ID = 'install.id';
