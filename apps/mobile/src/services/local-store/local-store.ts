import type { Auth, ThisDevice } from '@/services/auth/auth';
import {
  APP_FORM_ONLY,
  openDefinitions,
  type HeldDefinitions,
} from '@/services/form-engine/definitions/store';
import { NO_RECENT_PLACES, openRecentPlaces } from '@/services/places/recent';
import type { RecentPlaces } from '@/services/places/types';
import {
  openRecordStore,
  type RecordStore,
  type RecordStoreParts,
} from '@/services/record-store/store';
import { NoCipher, readCipherVersion } from '@/storage/database';
import { openDeviceIndex, type DeviceIndex } from '@/storage/device-index';
import { createDatabaseKeys } from '@/storage/key-manager';
import {
  createMemberFiles,
  type MemberFiles,
  type OpenedMember,
  type OpenMember,
} from '@/storage/member-files';
import type { RunnerParts } from '@/storage/migrations/runner';
import type { Clock, KeyStore, Random } from '@/storage/ports';

/**
 * What the first gate says. Collection is open only at `open`: with the member's file open, or with
 * no member yet.
 */
export type Protection =
  | 'checking'
  /** The build has no cipher, so nothing can be protected. */
  | 'no_cipher'
  /** The key store is silent, or the storage failed for a reason that passes. Nothing was changed. */
  | 'no_answer'
  /** A file of this member would not open. It is kept, and a fresh one is ready (PA-47). */
  | 'set_aside'
  /** The member's file was written by a newer app. */
  | 'newer'
  | 'open';

export interface LocalStoreState {
  readonly protection: Protection;
  /** It is being checked again, after the member pressed the button. */
  readonly isBusy: boolean;
}

export interface LocalStoreParts extends RunnerParts, Pick<RecordStoreParts, 'app'> {
  readonly keys: KeyStore;
  readonly clock: Clock;
  readonly random: Random;
  readonly auth: Pick<Auth, 'state' | 'open' | 'subscribe' | 'onSignedIn'>;
}

export interface LocalStore {
  readonly state: () => LocalStoreState;
  readonly subscribe: (listener: () => void) => () => void;
  /** The first gate, at every start and at Try again. */
  check(): Promise<void>;
  /** The member has read that a file was kept, and is not told of it again. */
  carryOn(): Promise<void>;
  /** The households of who is signed in. Null at a closed gate, and where nobody is. */
  readonly records: () => RecordStore | null;
  /** How many of theirs wait in files that were set aside, as last counted (PA-47). */
  readonly keptWaiting: () => number;
  /** The versions of the form in the same file. Where none is open, the form of the app. */
  readonly forms: () => HeldDefinitions;
  /** The villages that they have chosen before, from the same file. Where none is open, none. */
  readonly recentPlaces: () => RecentPlaces;
}

/** One member's file, open or not. */
interface Attempt {
  readonly memberId: string;
  readonly device: ThisDevice;
  readonly member: OpenedMember;
  readonly records: RecordStore | null;
  readonly forms: HeldDefinitions;
  readonly recentPlaces: RecentPlaces;
}

const isOpen = (member: OpenedMember): member is OpenMember => typeof member !== 'string';
/** Nothing of the file can be used. */
const closed = { records: null, forms: APP_FORM_ONLY, recentPlaces: NO_RECENT_PLACES };

/** The order in which a phone is opened: the cipher, who is signed in, and then their own file. */
export function createLocalStore(parts: LocalStoreParts): LocalStore {
  const { storage, files, auth, keys, clock, random, sha256, app } = parts;
  const listeners = new Set<() => void>();
  let state: LocalStoreState = { protection: 'checking', isBusy: false };
  let phone: { readonly index: DeviceIndex; readonly members: MemberFiles } | null = null;
  let current: Attempt | null = null;
  /** Of who is signing in. It becomes the current one with them, and not before. */
  let next: Attempt | null = null;
  let checking: Promise<void> | null = null;

  function become(change: Partial<LocalStoreState>): void {
    state = { ...state, ...change };
    listeners.forEach((listener) => listener());
  }

  async function openPhone() {
    files.prepare();
    await readCipherVersion(storage);
    if (phone === null) {
      const index = await openDeviceIndex(storage, files);
      const databaseKeys = createDatabaseKeys(keys, random);
      phone = { index, members: createMemberFiles({ ...parts, keys: databaseKeys, index }) };
    }
    return phone;
  }

  async function attempt(
    memberId: string,
    device: ThisDevice,
    earlier: OpenedMember | undefined,
  ): Promise<Attempt> {
    const { members } = await openPhone();
    // Never the same file twice: each file has one writer.
    const member =
      earlier !== undefined && isOpen(earlier) ? earlier : await members.open(memberId);
    if (!isOpen(member)) return { memberId, device, member, ...closed };
    try {
      const own = { member, memberId, device, app, clock, random, sha256 };
      const records = await openRecordStore(own);
      const forms = await openDefinitions({ member, clock, sha256 });
      const recentPlaces = openRecentPlaces(member, clock);
      return { memberId, device, member, records, forms, recentPlaces };
    } catch {
      return { memberId, device, member, ...closed };
    }
  }

  function protectionOf({ memberId, member, records }: Attempt): Protection {
    if (!isOpen(member)) return member;
    if (records === null || phone === null) return 'no_answer';
    const { files: known } = phone.index.of(memberId);
    return known.some(({ kept }) => kept?.memberKnows === false) ? 'set_aside' : 'open';
  }

  async function look(): Promise<Protection> {
    try {
      await openPhone();
      if (auth.state().stage !== 'open') await auth.open();
      const { stage, memberId, device } = auth.state();
      if (stage !== 'open') return 'no_answer';
      if (memberId === null || device === null) return 'open';
      current = await attempt(memberId, device, current?.member);
      return protectionOf(current);
    } catch (error) {
      return error instanceof NoCipher ? 'no_cipher' : 'no_answer';
    }
  }

  const close = (one: Attempt | null, stays: Attempt | null) => {
    if (one === null || !isOpen(one.member) || one.member === stays?.member) return;
    one.member.database.close().catch(() => undefined);
  };

  // The sign-in waits for this. A file that does not open is no reason to refuse it: the gate says
  // so, and tries again.
  auth.onSignedIn(async ({ memberId, deviceId, deviceCode }) => {
    const device = { id: deviceId, code: deviceCode };
    const earlier = [next, current].find((one) => one?.memberId === memberId)?.member;
    const dropped = next;
    next = await attempt(memberId, device, earlier).catch((): Attempt => {
      return { memberId, device, member: 'no_answer', ...closed };
    });
    if (dropped?.member !== current?.member) close(dropped, next);
  });

  auth.subscribe(() => {
    if (next === null || auth.state().memberId !== next.memberId) return;
    const before = current;
    current = next;
    next = null;
    close(before, current);
    become({ protection: protectionOf(current) });
  });

  return {
    state: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    check() {
      checking ??= (async () => {
        become({ isBusy: true });
        become({ protection: await look(), isBusy: false });
        checking = null;
      })();
      return checking;
    },

    async carryOn() {
      if (phone !== null && current !== null) {
        await phone.index
          .change(current.memberId, (here) => ({
            ...here,
            files: here.files.map((file) =>
              file.kept === null ? file : { ...file, kept: { ...file.kept, memberKnows: true } },
            ),
          }))
          // They are told once more at the next start, which is better than being held up here.
          .catch(() => undefined);
      }
      become({ protection: 'open' });
    },

    records: () => (state.protection === 'open' ? (current?.records ?? null) : null),

    keptWaiting() {
      if (phone === null || current === null) return 0;
      const { files: known } = phone.index.of(current.memberId);
      return known.reduce((sum, { kept, waiting }) => sum + (kept === null ? 0 : waiting), 0);
    },
    forms: () => current?.forms ?? APP_FORM_ONLY,
    recentPlaces: () => current?.recentPlaces ?? NO_RECENT_PLACES,
  };
}
