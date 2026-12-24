import type { Sending } from '@/services/record-store/sending';

import type { CheckinFile } from './answer-part';

/** A file on this phone other than the one in which its member is at work (PA-47, D12). */
export interface OtherFile {
  readonly memberId: string;
  readonly fileNo: number;
  /** It was set aside, and opens again. */
  readonly isKept: boolean;
  /** Households without a receipt, as last counted. */
  readonly waiting: number;
}

/** One of them, open only to send from it. No screen, no read model and no event ever sees it. */
export interface LentHouseholds {
  readonly sending: Sending;
  readonly checkin: CheckinFile;
  /** Its member has signed in and wants the file, which is being closed. */
  readonly takenBack: AbortSignal;
  close(): Promise<void>;
}

/** The files as the phone has them. The app's local store is one. */
export interface OtherFiles {
  /** Those from which anything can go. The phone knows them without a key. */
  list(): readonly OtherFile[];
  /** Null where it cannot be opened, now or at all. It is then left as it is. */
  open(file: OtherFile): Promise<LentHouseholds | null>;
}

export interface OtherMembers {
  /**
   * Those worth a look, in the order of the run: the files of who is signed in that were set aside,
   * and then those of the others, one member after the other, the current file of each first.
   */
  toSend(memberId: string | null): readonly OtherFile[];
  /** A run has looked into it to the end. From here on its count can be believed. */
  looked(file: OtherFile): void;
}

const keyOf = ({ memberId, fileNo }: OtherFile): string => `${memberId} ${fileNo}`;

/** One member after the other, and the current file of each before those that were set aside. */
export const inOrder = (one: OtherFile, two: OtherFile): number =>
  one.memberId === two.memberId
    ? Number(one.isKept) - Number(two.isKept) || one.fileNo - two.fileNo
    : Number(one.memberId > two.memberId) * 2 - 1;

/**
 * The count beside a file can be wrong, where the phone could not write it down after a Save (F1 in
 * docs/test-records/phase-1/loss-paths.md). A household must not wait for ever because of that, so
 * after each start of the app every file is looked into once, whatever its count says.
 */
export function createOtherMembers({ list }: Pick<OtherFiles, 'list'>): OtherMembers {
  const looked = new Set<string>();
  return {
    toSend(memberId) {
      const worth = list().filter((file) => file.waiting > 0 || !looked.has(keyOf(file)));
      const own = worth.filter((file) => file.memberId === memberId);
      const others = worth.filter((file) => file.memberId !== memberId);
      return [...own.sort(inOrder), ...others.sort(inOrder)];
    },
    looked: (file) => void looked.add(keyOf(file)),
  };
}
