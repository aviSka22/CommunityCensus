import type { AskOnline } from '@/services/duplicates/online-check';
import type {
  DefinitionStore,
  FormDefinition,
  HardProblem,
  SoftProblem,
  StoredVersion,
} from '@/services/form-engine';
import type { Rules } from '@/services/location/rule';
import type { LocationPlatform } from '@/services/location/service';
import type { Named, PlaceLists, PlaceRow, Places, RecentPlaces } from '@/services/places/types';
import type { RecordStore } from '@/services/record-store/store';
import type {
  Answer,
  Answers,
  DraftLocation,
  DraftPerson,
  OnlineCheck,
  WhyNone,
  YesOrNo,
} from '@/services/record-store/types';
import type { Clock, Random } from '@/storage/ports';

import type { Page } from './pages';
import type { Timing } from './timing';

/** What did not work, for the words of the error state. What was given stays on the screen. */
export interface Trouble {
  /** `drafts`: the unfinished households could not be read. A new form can be begun all the same. */
  readonly at: 'start' | 'drafts' | 'discard' | 'answer' | 'decline' | 'save';
  readonly isFull: boolean;
}

/** One question of the household, or of a person. `at_home` and `place` are no questions. */
export interface QuestionAt {
  readonly at: string;
  readonly person: string | null;
}

/** An unfinished household, as the list of them shows it. */
export interface DraftLine {
  readonly id: string;
  /** As it would be saved now, or null while the head has no name. */
  readonly headName: string | null;
  /** The names of the village or ward, or null while there is none, or none that can be read. */
  readonly village: Named['names'] | null;
  readonly startedAt: string;
  /** When something was last written in it. */
  readonly changedAt: string;
  /** Where it opens again: the 3 of "Step 3 of 5". */
  readonly step: number;
  /** Nothing was written in it for seven days. It is only shown so, and never removed for it. */
  readonly isOld: boolean;
  /** False where this app cannot draw the version that it was begun on. It is kept as it is. */
  readonly canOpen: boolean;
  /** The change of a household that is saved, which is not sent until this is saved or given up. */
  readonly isChange: boolean;
  /** False for a change, and for a draft that nobody can look into first. */
  readonly canDiscard: boolean;
}

/** Another household of this member on this phone, as the page shows it that asks about it. */
export interface AlikeHousehold {
  readonly id: string;
  readonly isDraft: boolean;
  readonly headName: string | null;
  /** Null in a draft that has none yet, and in a household whose details are gone from the phone. */
  readonly mobile: string | null;
  /** The names of the village or ward, or null while there is none, or none that can be read. */
  readonly village: Named['names'] | null;
  /** Null for a draft. */
  readonly reference: string | null;
  /** When it was saved last, or begun. */
  readonly at: string;
  /** What is another one in the household of the form. */
  readonly differs: readonly ('headName' | 'mobile' | 'village')[];
}

/** Why this family may be counted already. */
export interface Alike {
  /** Three at most, the likeliest first. Null where the phone could not look at its households. */
  readonly onPhone: readonly AlikeHousehold[] | null;
  /** Where the member may take this form off the phone. A household that was saved stays (S16). */
  readonly canDiscard: boolean;
  /** Where and when the server has a household with this number. It says no more of it. */
  readonly counted: {
    readonly taluk: Named['names'] | null;
    /** The day in India. */
    readonly date: string;
  } | null;
}

/** All that the pages of the form show. `answers` and `persons` are what the engine is given. */
export interface CollectionState {
  /**
   * `explaining`: why the app asks for the location, once, before the system's own question.
   * `choose`: Add household has found unfinished ones, and the member says which, or a new one.
   * `declining`: the family does not agree, and the member confirms the village.
   * `duplicate`: Next or Save has found that this family may be counted already.
   */
  readonly stage:
    | ('closed' | 'explaining' | 'opening' | 'choose')
    | ('form' | 'declining' | 'duplicate' | 'saving' | 'saved');
  /** The unfinished households while there is one to be chosen, the newest first. */
  readonly drafts: readonly DraftLine[];
  readonly page: Page;
  /** The version that this household was begun on, and is saved on. Null until a form is open. */
  readonly definition: FormDefinition | null;
  /** The day in India, on the phone's clock. */
  readonly today: string;
  readonly atHome: YesOrNo | null;
  /**
   * What is chosen so far: a village or ward, or what one is still to be chosen in. The remembered
   * place stands here until the member goes on from it, or takes another.
   */
  readonly place: PlaceRow | null;
  /** The list of places could not be opened, so nothing is known yet of the place that stood here. */
  readonly isPlaceUnread: boolean;
  /**
   * The place in which this household was begun is not offered any more: what is left of it stands
   * here, and another one is asked for. The draft keeps the old one until then.
   */
  readonly isPlaceGone: boolean;
  /**
   * What the phone has found of where it is, and under which rule. Null until it was to look, and
   * for a family that is met somewhere else.
   */
  readonly location: DraftLocation | null;
  /** Save found that the district wants a reading and there is none: the sheet that asks why. */
  readonly isAskedWhy: boolean;
  /** What the server said last of a mobile number that was typed here. */
  readonly onlineCheck: OnlineCheck | null;
  /** Next waits for the server's answer about the number, for three seconds at most. */
  readonly isAsking: boolean;
  /** The mobile number of this household that another one on this phone was found to have. */
  readonly mobileOnPhone: string | null;
  /** What the page of a possible duplicate shows. Null while it is read, and at any other time. */
  readonly alike: Alike | null;
  /** The name of the head stands here too, although the draft holds it once, on the head. */
  readonly answers: Answers;
  /** In the order of the cards. The first one is the head. */
  readonly persons: readonly DraftPerson[];
  /** The person whose card is open. */
  readonly openCard: string | null;
  /** The question to bring into sight. A new object each time it is to move. */
  readonly look: QuestionAt | null;
  /** What Next or Save found that keeps the member here. The next answer takes its own away. */
  readonly problems: readonly HardProblem[];
  /** What Save found that is to be asked about once: the sheet of the soft checks on Review. */
  readonly soft: readonly SoftProblem[];
  /** What the member has passed in this form so far. Review lists what still stands of it. */
  readonly passed: readonly SoftProblem[];
  readonly lastSubCommunity: string | null;
  /** The page was opened from Review, and leads back to it. */
  readonly isChanging: boolean;
  /** The household is saved, and this is a change of it (S16). What was said to the notice stands. */
  readonly isOfSaved: boolean;
  readonly trouble: Trouble | null;
  /** The last family did not agree, and nothing about it is stored. */
  readonly isDeclined: boolean;
  readonly saved: {
    readonly reference: string;
    /** The member's own households on this phone, or null where they could not be counted. */
    readonly ownCount: number | null;
  } | null;
}

/** What the member can do. Each act is on the storage before the form goes on to another page. */
export interface Collection {
  readonly state: () => CollectionState;
  readonly subscribe: (listener: () => void) => () => void;
  readonly timing: Timing;
  /** Where the lists of places look that a page opens. */
  readonly placeLists: PlaceLists;
  /** What is left on the phone, when that is little. */
  lowSpace(): number | null;

  /** Add household: a new form, or the list where any household is unfinished. */
  start(): Promise<void>;
  /** The member has read why. The system asks, once, and what was tapped before goes on. */
  askLocation(): Promise<void>;
  /** A new form, whatever is unfinished: from the list, and from Saved. */
  startNew(): Promise<void>;
  /** An unfinished household at the question where it stood, on its own version of the form. */
  resume(draftId: string): Promise<void>;
  /** Off the list, and off the phone. Asked before by a dialog that names the family. */
  discard(draftId: string): Promise<void>;
  /**
   * Told when somebody else may be signed in. The form of the member before is theirs alone, and
   * so is what is said after it.
   */
  followMember(): void;
  /**
   * Told when the app comes to the front, and when another one covers it. From behind it nothing
   * looks for where the phone is.
   */
  inFront(isInFront: boolean): void;

  meetAt(atHome: YesOrNo): void;
  /** The draft holds a village or ward, or none: a wider place is only on the way to one. */
  choosePlace(place: PlaceRow): void;
  /** Of the household, or of one person. A tap is kept at once, a typed text after a pause. */
  answer(code: string, answer: Answer, person?: string | null): void;
  /** The field was left, so its text is kept now. */
  leaveField(code: string, person?: string | null): void;

  /** Adds cards up to this number, or takes the untouched ones from the end. */
  setPeople(count: number): void;
  addPerson(): void;
  /** Asked before by a dialog. Never the head. */
  removePerson(id: string): void;
  /** One at a time. Null folds the one that is open. */
  openCard(id: string | null): void;

  /** The phone looks for another minute. The best reading so far stays until there is a better one. */
  lookAgain(): void;
  /** Of the minute, or 0 while the phone does not look. */
  secondsLeft(): number;

  /** `passed` are the soft problems that the member has passed just now. */
  next(passed?: readonly SoftProblem[]): Promise<void>;
  /**
   * The page before, or what stood there before the trouble. From the first page, from Review of a
   * household that is being changed, and where an answer or a form was in trouble, the form is
   * closed.
   */
  back(): void;
  /** From Review to one question; `at_home` and `place` for the two that are none. */
  change(page: Page, code: string, person?: string | null): void;
  /** `why` is the reason that the member has chosen just now for a location that is missing. */
  save(passed?: readonly SoftProblem[], why?: WhyNone): Promise<void>;
  /** Not the same family: what was tapped goes on, and what was shown is not asked about again. */
  passDuplicate(): Promise<void>;
  /**
   * The same family: this form goes off the phone. Asked before by the dialog that names it. Where
   * one of the others is a draft, the list offers it next.
   */
  discardDuplicate(): Promise<void>;
  /** The member has confirmed the village: one more is counted there, and nothing else stays. */
  decline(villageId: string): Promise<void>;
  /** After trouble. */
  tryAgain(): Promise<void>;
  /**
   * The member leaves the form, or the screen after it. A draft stays if it holds a family, and the
   * change of a household if anything was changed in it.
   */
  close(): Promise<void>;
}

/** The part of the record store that the form uses. */
export type CollectionRecords = Pick<
  RecordStore,
  | 'createDraft'
  | 'listDrafts'
  | 'updateDraft'
  | 'putPlace'
  | 'putLocation'
  | 'putOnlineCheck'
  | 'putProgress'
  | 'eraseEmptyDraft'
  | 'eraseEmptyChange'
  | 'discardDraft'
  | 'decline'
  | 'lastPlace'
  | 'lastSubCommunity'
  | 'countByState'
  | 'phoneMatches'
  | 'save'
>;

/** The versions of the form that this phone holds. */
export interface Forms extends DefinitionStore {
  /** Any of them, also one on which no new form is begun, for a draft that was begun on it. */
  get(versionNo: number): StoredVersion | null;
  /** Whether phones look for their location: for the state, and for districts of their own mind. */
  locationRules(): Rules;
}

export interface CollectionParts {
  /** The households of who is signed in; null where nobody is. */
  readonly records: () => CollectionRecords | null;
  /** How many more of theirs there are: in files that were set aside, and at the server alone. */
  readonly ownBeside: () => number;
  readonly forms: () => Forms;
  readonly freeBytes: () => number;
  readonly clock: Clock;
  readonly random: Pick<Random, 'uuid'>;
  readonly timing: Timing;
  readonly places: Places;
  /** Of who is signed in. */
  readonly recentPlaces: () => RecentPlaces;
  /** The phone itself, which says where it is. */
  readonly location: LocationPlatform;
  /** The server, which says whether a family with a number is counted already. Null for no answer. */
  readonly askOnline: AskOnline;
}
