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
  openToBeSent,
  type RecordStore,
  type RecordStoreParts,
} from '@/services/record-store/store';
import type { OtherFile, OtherFiles } from '@/services/sync/other-members';
import { NoCipher, readCipherVersion } from '@/storage/database';
import { NOTHING_KNOWN, openDeviceIndex, type DeviceIndex } from '@/storage/device-index';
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
  readonly auth: Pick<Auth, 'state' | 'open' | 'subscribe' | 'onSignedIn' | 'uploadCredential'>;
  /**
   * Whether somebody has the app before them. A phone can also start it in the background, and then
   * nobody can be asked for anything, and no file is set aside.
   */
  readonly isSeen: () => boolean;
}

export interface LocalStore {
  readonly state: () => LocalStoreState;
  readonly subscribe: (listener: () => void) => () => void;
  /** The first gate has looked at this phone, whatever it found. Before that nothing is known. */
  readonly hasLooked: () => boolean;
  /** The first gate, at every start and at Try again. */
  check(): Promise<void>;
  /**
   * Somebody has the app before them now. A gate that did not open while nobody was there is looked
   * at again: with somebody there, more can be done about it.
   */
  seen(): Promise<void>;
  /** The member has read that a file was kept, and is not told of it again. */
  carryOn(): Promise<void>;
  /** The households of who is signed in. Null at a closed gate, and where nobody is. */
  readonly records: () => RecordStore | null;
  /** How many of theirs wait in files that were set aside, as last counted (PA-47). */
  readonly keptWaiting: () => number;
  /**
   * The files of this phone in which nobody is at work: those of the other members, and those that
   * were set aside. Only the engine asks for them, and only to send. A file of the member that does
   * not open holds back nobody else's (PA-47); what they have set aside then waits with it.
   */
  readonly others: OtherFiles;
  /**
   * How many households of the other members of this phone are not sent yet, as last counted. It is
   * all that anybody is told of them.
   */
  readonly othersWaiting: () => number;
  /** What the phone knows of a member beside their files. For the check-in, and nobody else (S17). */
  readonly beside: Pick<DeviceIndex, 'of' | 'change'>;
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

/** Every household that the server holds is after this one. */
const FROM_THE_FIRST = '0';

const isOpen = (member: OpenedMember): member is OpenMember => typeof member !== 'string';
/** Nothing of the file can be used. */
const closed = { records: null, forms: APP_FORM_ONLY, recentPlaces: NO_RECENT_PLACES };

/** The order in which a phone is opened: the cipher, who is signed in, and then their own file. */
export function createLocalStore(parts: LocalStoreParts): LocalStore {
  const { storage, files, auth, keys, clock, random, sha256, app, isSeen } = parts;
  const listeners = new Set<() => void>();
  let state: LocalStoreState = { protection: 'checking', isBusy: false };
  let phone: { readonly index: DeviceIndex; readonly members: MemberFiles } | null = null;
  let current: Attempt | null = null;
  /** Of who is signing in. It becomes the current one with them, and not before. */
  let next: Attempt | null = null;
  let checking: Promise<void> | null = null;
  /** Whether anybody was there when the gate was last looked at. */
  let wasSeen = true;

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
    isAnyoneThere: boolean,
  ): Promise<Attempt> {
    const { members } = await openPhone();
    // Never the same file twice: each file has one writer.
    const member =
      earlier !== undefined && isOpen(earlier)
        ? earlier
        : await members.open(memberId, isAnyoneThere);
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
    wasSeen = isSeen();
    try {
      await openPhone();
      if (auth.state().stage !== 'open') await auth.open();
      const { stage, memberId, device } = auth.state();
      if (stage !== 'open') return 'no_answer';
      if (memberId === null || device === null) return 'open';
      current = await attempt(memberId, device, current?.member, wasSeen);
      if (phone?.index.of(memberId).hasSignedIn === true) await tellOfSignIn(current);
      return protectionOf(current);
    } catch (error) {
      return error instanceof NoCipher ? 'no_cipher' : 'no_answer';
    }
  }

  const close = (one: Attempt | null, stays: Attempt | null) => {
    if (one === null || !isOpen(one.member) || one.member === stays?.member) return;
    one.member.database.close().catch(() => undefined);
  };

  /**
   * What the server said of the session before says nothing of the new one (PA-34). And the next
   * check-in names the households that it holds because there was no session (S17). A file that
   * cannot be told now, because it does not open, hears of it once it can, also after a new start.
   */
  async function tellOfSignIn({ memberId, records }: Attempt): Promise<void> {
    const said = { sending_on_credential: null, held_to_list: FROM_THE_FIRST };
    const isTold = await records?.sending.note(said).then(
      () => true,
      () => false,
    );
    const hasSignedIn = isTold !== true;
    if ((phone?.index.of(memberId).hasSignedIn ?? false) === hasSignedIn) return;
    await phone?.index
      .change(memberId, (here) => ({ ...here, hasSignedIn }))
      // Then the credential goes on, and the server holds what comes on it. Nothing is lost.
      .catch(() => undefined);
  }

  // The sign-in waits for this. A file that does not open is no reason to refuse it: the gate says
  // so, and tries again.
  auth.onSignedIn(async ({ memberId, deviceId, deviceCode }) => {
    const device = { id: deviceId, code: deviceCode };
    const earlier = [next, current].find((one) => one?.memberId === memberId)?.member;
    const dropped = next;
    next = await attempt(memberId, device, earlier, true).catch((): Attempt => {
      return { memberId, device, member: 'no_answer', ...closed };
    });
    await tellOfSignIn(next);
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

  function check(): Promise<void> {
    checking ??= (async () => {
      become({ isBusy: true });
      become({ protection: await look(), isBusy: false });
      checking = null;
    })();
    return checking;
  }

  return {
    state: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    check,

    async seen() {
      await checking;
      if (state.protection === 'no_answer' && !wasSeen) await check();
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

    hasLooked: () => state.protection !== 'checking',
    records: () => (state.protection === 'open' ? (current?.records ?? null) : null),

    keptWaiting() {
      if (phone === null || current === null) return 0;
      const { files: known } = phone.index.of(current.memberId);
      return known.reduce((sum, { kept, waiting }) => sum + (kept === null ? 0 : waiting), 0);
    },

    others: {
      list() {
        if (phone === null || state.protection === 'checking') return [];
        const list: OtherFile[] = [];
        for (const [memberId, { files: known }] of phone.index.all()) {
          const isOwn = memberId === current?.memberId || memberId === auth.state().memberId;
          if (isOwn && state.protection !== 'open') continue;
          for (const { fileNo, kept, waiting } of known) {
            const isAtWork = isOwn && kept === null;
            if (isAtWork || kept?.opensAgain === false) continue;
            list.push({ memberId, fileNo, isKept: kept !== null, waiting });
          }
        }
        return list;
      },
      async open({ memberId, fileNo, isKept }) {
        if (phone === null) return null;
        // Without their credential nothing could go from the file of another, so it is not opened.
        const isOwn = memberId === current?.memberId;
        if (!isOwn && (await auth.uploadCredential(memberId)) === null) return null;
        const member = await phone.members.openToSend(memberId, fileNo);
        if (member === null) return null;
        const { takenBack, close: giveBack } = member;
        const households = openToBeSent({ member, isKept, clock, sha256 });
        return { ...households, takenBack, close: giveBack };
      },
    },

    othersWaiting() {
      const others = [...(phone?.index.all() ?? [])].filter(([id]) => id !== current?.memberId);
      return others
        .flatMap(([, { files: known }]) => known)
        .reduce((sum, { waiting }) => sum + waiting, 0);
    },

    beside: {
      of: (memberId) => phone?.index.of(memberId) ?? NOTHING_KNOWN,
      change: (memberId, change) =>
        phone?.index.change(memberId, change) ?? Promise.reject(new Error('No phone is open.')),
    },
    forms: () => current?.forms ?? APP_FORM_ONLY,
    recentPlaces: () => current?.recentPlaces ?? NO_RECENT_PLACES,
  };
}
