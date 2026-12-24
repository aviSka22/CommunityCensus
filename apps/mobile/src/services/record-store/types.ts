import type { State } from './moves';

/** The answer to one question, by the type of the question (data/reference/record-format). */
export type Answer =
  | string
  | number
  | readonly string[]
  | { readonly birth_date: string }
  | { readonly age: number }
  /** Asked and not answered. A question that was not asked has no key at all. */
  | null;
export type Answers = Readonly<Record<string, Answer>>;

export interface Person {
  readonly id: string;
  readonly answers: Answers;
}

export interface Place {
  readonly district_id: string;
  readonly taluk_id: string;
  readonly hobli_id: string;
  readonly village_id: string;
}

/** Where a phone was, in whole microdegrees, and how far off that may be, in whole metres. */
export interface Reading {
  readonly lat_ud: number;
  readonly lon_ud: number;
  readonly accuracy_m: number;
  readonly at: string;
}

/** What a collector says where the district wants a reading and there is none. */
export type WhyNone = 'no_signal_indoors' | 'permission_refused' | 'entered_later';

export type Location =
  Reading | { readonly reason: 'rule_off' | 'no_reading' | 'met_elsewhere' | WhyNone };

/** Whether a phone looks for its location while a form is open (master plan Part 7, D13). */
export type LocationRule = 'off' | 'try' | 'required';

/**
 * How the looking stands for a household that is met at its home. A family that is met somewhere
 * else has none (PA-39).
 */
export interface DraftLocation {
  /** That of its district when the place was confirmed, whatever the server has said since. */
  readonly rule: LocationRule;
  /** The best one so far. */
  readonly reading: Reading | null;
  readonly state: 'trying' | 'found' | 'none' | 'refused';
  /** The collector was asked, under `required`. */
  readonly why?: WhyNone;
}

export type YesOrNo = 'yes' | 'no';

/**
 * What the server said when it was asked whether a family with this number is counted already: no,
 * or yes with the taluk and the day in India on which that was (master plan Part 7).
 */
export interface OnlineCheck {
  readonly mobile: string;
  readonly counted: boolean;
  /** Its names are null where the server does not know them. */
  readonly taluk: {
    readonly id: string;
    readonly names: { readonly kn: string; readonly en: string } | null;
  } | null;
  readonly date: string | null;
  /** The day in India on which it was asked. Another day may have another answer. */
  readonly day: string;
}

/** What one revision of a household says: byte format 1, before it is written down. */
export interface RecordContent {
  readonly format: 1;
  readonly record_id: string;
  readonly rev: number;
  readonly reference: string;
  readonly form_version: number;
  readonly member_id: string;
  readonly device_id: string;
  readonly app: { readonly build: number; readonly version: string };
  readonly saved_at: string;
  readonly consent: { readonly at: string; readonly notice_version: number };
  readonly place: Place;
  readonly answers: Answers;
  readonly persons: readonly Person[];
  readonly location: Location;
  readonly flags: readonly string[];
  readonly at_home: YesOrNo;
}

/** A person in a draft. No record says which answers were chosen in advance. */
export interface DraftPerson extends Person {
  /** The codes of the answers that the form chose, and that nobody has touched since (PA-39). */
  readonly presets?: readonly string[];
}

/** What was answered in a draft so far. */
export interface DraftContent {
  readonly answers: Answers;
  readonly persons: readonly DraftPerson[];
  /** As of a person, for the answers of the household. */
  readonly presets?: readonly string[];
}

/** Where a form stands: the page, and the question on it that was given something last. */
export interface Position {
  readonly page: string;
  /** Whose question it is. Null for one of the household. */
  readonly person: string | null;
  /** Null at the beginning of the page. */
  readonly code: string | null;
}

/** An unfinished form. The app never removes one by itself. */
export interface Draft extends DraftContent {
  readonly recordId: string;
  /** 0 for a household that was never saved, or the revision that is being changed (S16). */
  readonly baseRev: number;
  /** The form is finished on the version that it was begun on, whatever starts meanwhile. */
  readonly formVersion: number;
  /** Where the form reopens. */
  readonly position: Position;
  /** The page of the position. */
  readonly step: string;
  readonly place: Place | null;
  /** Null until the phone was to look, and for a family that is met somewhere else. */
  readonly location: DraftLocation | null;
  /** The last answer of the server about a number of this household, or null while there is none. */
  readonly onlineCheck: OnlineCheck | null;
  /** The answer to the first question of all, "Where are you meeting this family?" (PA-39). */
  readonly atHome: YesOrNo | null;
  /** The time of the first answer to the notice. */
  readonly consentAt: string | null;
  readonly createdAt: string;
  /** When something was last given in it, and not found by the phone. `isOld` counts from here. */
  readonly updatedAt: string;
}

/** How many families of a village did not agree to be counted. Nothing says who they were. */
export interface Declined {
  readonly villageId: string;
  readonly count: number;
}

/** What the caller of Save adds: the answers as they are to be kept, and what the form decided. */
export interface FinalAnswers {
  readonly answers: Answers;
  /** By the person's ID. The draft gives the persons and their order. */
  readonly persons: Readonly<Record<string, Answers>>;
  readonly consent: { readonly at: string; readonly notice_version: number };
  readonly location: Location;
  readonly flags: readonly string[];
  readonly atHome: YesOrNo;
}

export interface Revision {
  readonly recordId: string;
  readonly rev: number;
  readonly bytes: Uint8Array;
  readonly hash: string;
  readonly formVersion: number;
  readonly savedAt: string;
}

/** The one name of a revision's bytes. */
export type RevisionHash = Pick<Revision, 'rev' | 'hash'>;

/** What the server signs to say that it holds one revision, under the names it is sent with. */
export interface Receipt {
  readonly record_id: string;
  readonly rev: number;
  readonly payload_hash: string;
  readonly ledger_no: number;
  readonly ledger_epoch: number;
  /** The server's clock, as it wrote it. */
  readonly server_time: string;
  readonly key_id: string;
  readonly signature: string;
}

/** What the server signs to say up to which ledger entry a copy off its site holds everything. */
export interface SecuredMarker {
  readonly ledger_epoch: number;
  readonly secured_up_to: number;
  readonly source: 'offsite' | 'standin';
  readonly published_at: string;
  readonly key_id: string;
  readonly signature: string;
}

/** What the server signs after a restore: what it held above the floor is to be sent again. */
export interface ResendInstruction {
  readonly ledger_epoch: number;
  readonly floor: number;
  readonly issued_at: string;
  readonly key_id: string;
  readonly signature: string;
}

/** What the server signs to say which of the households that it was asked about it holds, and when. */
export interface HeldList {
  readonly server_time: string;
  readonly records: readonly { readonly record_id: string; readonly payload_hash: string }[];
  readonly key_id: string;
  readonly signature: string;
}

declare const passed: unique symbol;
/** Something signed that passed every check. No code but the check itself says so of anything. */
type Verified<Signed> = Signed & { readonly [passed]: true };
/** Nothing but `receipt-check.ts` of the sender makes one. */
export type VerifiedReceipt = Verified<Receipt>;
/** S17 makes these three, each in the one place that checks it. */
export type VerifiedMarker = Verified<SecuredMarker>;
export type VerifiedResend = Verified<ResendInstruction>;
export type VerifiedHeld = Verified<HeldList>;

/** What Save gives back: the same however often it is asked. */
export interface Saved extends Revision {
  readonly reference: string;
}

/** Another household of this member on this phone, that may be the same family (S15). */
export interface Match {
  readonly recordId: string;
  readonly kind: 'draft' | 'record';
  /** `mobile` also where the name of the head is the same. */
  readonly because: 'mobile' | 'name';
  readonly headName: string | null;
  readonly mobile: string | null;
  readonly villageId: string | null;
  /** Null for a draft. */
  readonly reference: string | null;
  /** When it was saved last, or begun. */
  readonly savedAt: string;
}

/** What a list shows of a saved household without reading its bytes. */
export interface SavedRecord {
  readonly id: string;
  readonly reference: string;
  readonly state: Exclude<State, 'draft' | 'sending'>;
  readonly latestRev: number;
  readonly headName: string | null;
  readonly villageId: string;
  readonly firstSavedAt: string;
  readonly lastSavedAt: string;
}
