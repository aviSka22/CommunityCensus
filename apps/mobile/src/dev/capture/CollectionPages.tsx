import { useContext } from 'react';

import { ForcedStateContext } from '@/design-system/states/forced-state';
import { ConsentView } from '@/screens/collection/Consent';
import { DeclinedView } from '@/screens/collection/Declined';
import { DiscardQuestion, DraftsView, useDraftName } from '@/screens/collection/Drafts';
import { AddedView, HouseholdView } from '@/screens/collection/Household';
import { LowSpaceSheet } from '@/screens/collection/LowSpace';
import { MeetingView } from '@/screens/collection/Meeting';
import { MembersView, RemoveQuestion } from '@/screens/collection/Members';
import { PlaceView } from '@/screens/collection/Place';
import { PossibleDuplicateView } from '@/screens/collection/PossibleDuplicate';
import { RespondentView } from '@/screens/collection/Respondent';
import { ReviewView } from '@/screens/collection/Review';
import { SavedView } from '@/screens/collection/Saved';
import type { PageProps, StepProps } from '@/screens/collection/StepPage';
import { HomeView } from '@/screens/home/Home';
import { useLanguage, type TextKey } from '@/i18n';
import {
  AT_HOME,
  PLACE,
  softIn,
  type Alike,
  type CollectionState,
  type DraftLine,
  type Page,
  type Trouble,
} from '@/services/collection';
import type { HardProblem } from '@/services/form-engine';
import { ALL_TYPES, VERSION_1 } from '@/services/form-engine/testing';
import type { Answers, DraftPerson } from '@/services/record-store/types';
import type { Progress } from '@/services/sending';

import { nothing } from '../gallery/Example';
import { nameOf, people, referenceOf } from '../gallery/family';

import { FOUND, LOOKING, LOOKING_ACTS } from './LocationPages';
import { ITS_HOBLI, listsOf, LONG_VILLAGE, VILLAGES } from './places';
import type { CapturedScreenProps } from './screens';

/** What went wrong in the fixtures that have these names. */
const TROUBLE: Readonly<Record<string, Trouble>> = {
  'not-started': { at: 'start', isFull: false },
  unread: { at: 'drafts', isFull: false },
  'not-discarded': { at: 'discard', isFull: false },
  'not-kept': { at: 'answer', isFull: false },
  'answer-full': { at: 'answer', isFull: true },
  'not-noted': { at: 'decline', isFull: false },
  'not-saved': { at: 'save', isFull: false },
  full: { at: 'save', isFull: true },
};

const TODAY = '2027-03-08';
const ADULT = { marital_status: 'married', education: 'sslc', work: 'own_farm' };
/** The people of the gallery by their numbers there, as one family of three generations. */
const FAMILY: readonly (readonly [who: number, answers: Answers])[] = [
  [2, { relation: 'head', gender: 'male', birth: { age: 67 }, ...ADULT }],
  [3, { relation: 'spouse', gender: 'female', birth: { age: 61 }, ...ADULT, work: 'home' }],
  [4, { relation: 'son', gender: 'male', birth: { birth_date: '1991-08-15' }, ...ADULT }],
  [
    0,
    {
      ...{ relation: 'daughter_in_law', gender: 'female', birth: { age: 31 }, ...ADULT },
      own_mobile: '0912345679',
    },
  ],
  [
    7,
    {
      ...{ relation: 'grandson', gender: 'male', birth: { age: 9 } },
      ...{ education: 'below_primary', studying: 'yes', study_class: 'class_04' },
    },
  ],
];
/** Two brothers who are alone, and have one name: the form asks whether that is right. */
const CHILDREN: typeof FAMILY = [
  [7, { relation: 'head', gender: 'male', birth: { age: 17 }, education: 'sslc', studying: 'no' }],
  [7, { relation: 'brother', gender: 'male', birth: { age: 12 }, education: 'primary' }],
];

/** The same people in the language of the picture. */
function usePeople(family: typeof FAMILY): readonly DraftPerson[] {
  const language = useLanguage();
  return family.map(([who, answers], at) => ({
    id: `p${at + 1}`,
    answers: { name: nameOf(people[who], language), lives_where: 'here', ...answers },
  }));
}

const none = () => Promise.resolve();
/** Nothing that is tapped in a picture does anything. */
const FLOW: StepProps['flow'] &
  PageProps<'startNew' | 'resume' | 'discard' | 'decline'>['flow'] &
  PageProps<'passDuplicate' | 'discardDuplicate'>['flow'] = {
  placeLists: listsOf(VILLAGES),
  startNew: none,
  resume: none,
  discard: none,
  meetAt: nothing,
  choosePlace: nothing,
  ...LOOKING_ACTS,
  answer: nothing,
  leaveField: nothing,
  setPeople: nothing,
  addPerson: nothing,
  removePerson: nothing,
  openCard: nothing,
  next: none,
  back: nothing,
  change: nothing,
  save: none,
  decline: none,
  passDuplicate: none,
  discardDuplicate: none,
  tryAgain: none,
};

/** A form with every answer of a made-up family, changed by what the fixture is about. */
function useForm(page: Page, fixture: string, change: Partial<CollectionState> = {}) {
  const persons = usePeople(FAMILY);
  const form: CollectionState = {
    stage: 'form',
    drafts: [],
    page,
    definition: VERSION_1,
    today: TODAY,
    atHome: 'yes',
    place: LONG_VILLAGE,
    isPlaceUnread: false,
    isPlaceGone: false,
    location: FOUND,
    isAskedWhy: false,
    onlineCheck: null,
    isAsking: false,
    mobileOnPhone: null,
    alike: null,
    answers: {
      consent_count: 'yes',
      consent_contact: 'yes',
      sub_community: 'sc04',
      head_name: persons[0]?.answers['name'] ?? '',
      // Ten digits that begin with 0 are no one's number.
      mobile: '0912345678',
      ration_card: 'bpl',
      income_band: 'not_said',
      house_ownership: 'own',
      land: 'upto_2_acres',
      respondent: 'p1',
    },
    persons,
    openCard: null,
    look: null,
    problems: [],
    soft: [],
    passed: [],
    lastSubCommunity: null,
    isChanging: false,
    trouble: TROUBLE[fixture] ?? null,
    isDeclined: false,
    saved: null,
    ...change,
  };
  return { form, flow: FLOW, offline: false };
}

const NEW = { atHome: null, answers: {}, persons: [], place: null, location: null } as const;
/** What stands beside a question of the visit that Next was pressed on without an answer. */
const missing = (question: string, words: TextKey): HardProblem => ({
  ...{ kind: 'hard', code: 'mandatory_missing', person: null },
  question,
  words,
});
/** A question of the form that Next was pressed on: the page has moved to it, and says why. */
const at = (question: string, person: string | null = null) => ({ look: { at: question, person } });

/** How the sending goes in the fixtures of Home that are about it. */
const PROGRESS: Readonly<Record<string, Progress>> = {
  sending: { isSending: true, stopped: null },
  failed: { isSending: false, stopped: 'failed' },
  'check-date': { isSending: false, stopped: 'certificate_date' },
  'sign-in': { isSending: false, stopped: 'sign_in_needed' },
};

/**
 * `none`, `one` and `many` are counts, and `attention` is one more; `declined` is Home after a
 * family that did not agree. The others, `sent` too, are how the sending goes.
 */
export function HomePage({ fixture }: CapturedScreenProps) {
  const all = { none: 0, declined: 0, one: 1 }[fixture] ?? 1204;
  // The strip is forced from outside; what Sync now says without a network is Home's own.
  const offline = useContext(ForcedStateContext) === 'offline';
  return (
    <HomeView
      counted={{
        state: 'ready',
        all,
        waiting: fixture === 'sent' ? 0 : all,
        stuck: fixture === 'attention' ? 2 : 0,
      }}
      progress={PROGRESS[fixture] ?? { isSending: false, stopped: null }}
      isDeclined={fixture === 'declined'}
      offline={offline}
      onAdd={nothing}
      onReadAgain={nothing}
      onSync={nothing}
      onSignInAgain={nothing}
      slots={{}}
    />
  );
}

export function MeetingPage({ fixture }: CapturedScreenProps) {
  const change: Record<string, Partial<CollectionState>> = {
    new: NEW,
    missing: { ...NEW, problems: [missing(AT_HOME, 'check.hard.mandatory_missing')] },
  };
  return <MeetingView {...useForm('meeting', fixture, change[fixture])} />;
}

/** In `agreed` the second question has come, and Next was pressed without its answer. */
export function ConsentPage({ fixture }: CapturedScreenProps) {
  const change: Record<string, Partial<CollectionState>> = {
    new: NEW,
    missing: { ...NEW, ...at('consent_count') },
    agreed: { answers: { consent_count: 'yes' }, ...at('consent_contact') },
    declined: { answers: { consent_count: 'no' } },
  };
  return <ConsentView {...useForm('consent', fixture, change[fixture])} />;
}

/** `new` is a phone that knows no village yet, and `not-opened` one that cannot say which it knows. */
export function DeclinedPage({ fixture }: CapturedScreenProps) {
  const isUnread = fixture === 'not-opened';
  const place = fixture === 'new' || isUnread ? { place: null, isPlaceUnread: isUnread } : {};
  return <DeclinedView {...useForm('consent', fixture, { stage: 'declining', ...place })} />;
}

/** Four families: at Review, with a name alone and long ago, only just begun, and of a later app. */
export function DraftsPage({ fixture }: CapturedScreenProps) {
  const language = useLanguage();
  const nameIt = useDraftName();
  const line = (who: number, at: string, more: Partial<DraftLine> = {}): DraftLine => ({
    id: `d${who}`,
    headName: nameOf(people[who], language),
    village: LONG_VILLAGE.names,
    startedAt: at,
    changedAt: at,
    step: 5,
    isOld: false,
    canOpen: true,
    canDiscard: true,
    ...more,
  });
  const drafts = [
    line(2, '2027-03-08T05:46:03Z'),
    line(5, '2027-03-08T04:10:00Z', { headName: null, step: 1, village: null }),
    line(0, '2027-02-20T11:05:00Z', { isOld: true, step: 3 }),
    line(1, '2027-02-19T06:30:00Z', { isOld: true, step: 1, canOpen: false, canDiscard: false }),
  ];
  const list = useForm('meeting', fixture, { stage: 'choose', drafts });
  const asked = { discard: drafts[0], 'discard-nameless': drafts[1] }[fixture];
  return (
    <>
      <DraftsView {...list} />
      {asked === undefined ? null : (
        <DiscardQuestion name={nameIt(asked)} onDiscard={nothing} onKeep={nothing} />
      )}
    </>
  );
}

/**
 * `one` was found on this phone, `counted` by the server, and `most` is all that can stand here. In
 * `unsearched` the phone could not look.
 */
export function PossibleDuplicatePage({ fixture }: CapturedScreenProps) {
  const language = useLanguage();
  const isLoading = useContext(ForcedStateContext) === 'loading';
  const form = useForm('household', fixture);
  const { head_name: headName, mobile } = form.form.answers;
  const same = { headName: String(headName), mobile: String(mobile), village: LONG_VILLAGE.names };
  const saved = { isDraft: false, at: '2027-03-01T05:46:03Z', differs: [] } as const;
  const [another] = VILLAGES;
  const onPhone: NonNullable<Alike['onPhone']> = [
    {
      ...{ ...saved, ...same, id: 'r1', reference: referenceOf(0) },
      ...{ headName: nameOf(people[5], language), differs: ['headName'] },
    },
    {
      ...{ ...saved, ...same, id: 'r2', reference: referenceOf(1) },
      ...{ village: another?.names ?? null, mobile: '0912345679', differs: ['mobile', 'village'] },
    },
    {
      ...{ ...saved, ...same, id: 'd1', isDraft: true, reference: null },
      ...{ headName: null, village: null, differs: ['headName', 'village'] },
    },
  ];
  const counted = { taluk: LONG_VILLAGE.taluk?.names ?? null, date: '2027-02-27' };
  const canDiscard = true;
  const alike: Readonly<Record<string, Alike>> = {
    one: { onPhone: onPhone.slice(0, 1), counted: null, canDiscard },
    most: { onPhone, counted, canDiscard },
    counted: { onPhone: [], counted, canDiscard },
    unsearched: { onPhone: null, counted: null, canDiscard },
  };
  return (
    <PossibleDuplicateView
      {...form}
      form={{
        ...form.form,
        stage: 'duplicate',
        alike: isLoading ? null : (alike[fixture] ?? null),
      }}
    />
  );
}

export function PlacePage({ fixture }: CapturedScreenProps) {
  const change: Record<string, Partial<CollectionState>> = {
    new: NEW,
    missing: { ...NEW, problems: [missing(PLACE, 'place.missing')] },
    'not-opened': { place: null, isPlaceUnread: true },
    gone: { place: ITS_HOBLI, isPlaceGone: true },
  };
  return <PlaceView {...useForm('place', fixture, change[fixture])} />;
}

export function HouseholdPage({ fixture }: CapturedScreenProps) {
  const change: Record<string, Partial<CollectionState>> = {
    new: { ...NEW, location: LOOKING },
    missing: { answers: { sub_community: 'other' }, ...at('sub_community_other') },
    wrong: { answers: { sub_community: 'sc04', mobile: '091234567' }, ...at('mobile') },
    changing: { isChanging: true },
  };
  return <HouseholdView {...useForm('household', fixture, change[fixture])} />;
}

/** Version 1 has no added question: these are of a form that has every type of them. */
export function AddedPage({ fixture }: CapturedScreenProps) {
  const change = { definition: ALL_TYPES, answers: { q002: ['bicycle'], q005: '1998-6-' } };
  return <AddedView {...useForm('added', fixture, change)} />;
}

/** `first` is the page as it opens; in `open` a card holds a problem; `staying` was told two. */
export function MembersPage({ fixture }: CapturedScreenProps) {
  const persons = usePeople(FAMILY);
  const [head, second, third] = persons;
  const known = (person = head, ...codes: string[]) => ({
    ...person,
    id: person?.id ?? '',
    answers: Object.fromEntries(
      Object.entries(person?.answers ?? {}).filter(([code]) => codes.includes(code)),
    ),
  });
  const change: Record<string, Partial<CollectionState>> = {
    first: { persons: [known(head, 'name', 'relation', 'lives_where')], openCard: 'p1' },
    open: {
      persons: [
        ...persons.slice(0, 1),
        known(second, 'name', 'relation', 'gender', 'lives_where'),
        ...persons.slice(2, 4),
        known({ id: 'p5', answers: { lives_where: 'here' } }, 'lives_where'),
      ],
      openCard: 'p2',
      ...at('birth', 'p2'),
    },
    staying: { persons: [...persons.slice(0, 2), known(third, 'name', 'lives_where')] },
  };
  const page = useForm('members', fixture, change[fixture]);
  return (
    <>
      <MembersView {...page} said={fixture === 'staying' ? 2 : 0} />
      {fixture === 'remove' ? (
        <RemoveQuestion
          name={{ text: String(third?.answers['name']) }}
          onRemove={nothing}
          onClose={nothing}
        />
      ) : null}
    </>
  );
}

/** `many` is more than the rows of a page; in `children` nobody is 18, and nobody was chosen. */
export function RespondentPage({ fixture }: CapturedScreenProps) {
  const children = usePeople(CHILDREN);
  const everyone = usePeople(people.map(({ age }, who) => [who, { birth: { age } }] as const));
  const change: Record<string, Partial<CollectionState>> = {
    many: { persons: everyone },
    children: { persons: children, answers: {}, ...at('respondent') },
  };
  return <RespondentView {...useForm('respondent', fixture, change[fixture])} />;
}

/** `asked` is the sheet that Save opens, and `passed` the page after its button. */
export function ReviewPage({ fixture }: CapturedScreenProps) {
  const persons = usePeople(CHILDREN);
  const { form, flow, offline } = useForm(
    'review',
    fixture,
    fixture === 'asked' || fixture === 'passed'
      ? { persons }
      : { stage: fixture === 'saving' ? 'saving' : 'form' },
  );
  const { toAsk } = softIn(form);
  const soft = fixture === 'asked' ? toAsk : [];
  const passed = fixture === 'passed' ? toAsk : [];
  return <ReviewView form={{ ...form, soft, passed }} flow={flow} offline={offline} />;
}

export function SavedPage({ fixture }: CapturedScreenProps) {
  const offline = useContext(ForcedStateContext) === 'offline';
  return (
    <SavedView
      saved={{ reference: referenceOf(0), ownCount: fixture === 'first' ? 1 : 1204 }}
      offline={offline}
      onNext={nothing}
      onDone={nothing}
    />
  );
}

export function LowSpacePage() {
  return (
    <>
      <HomePage fixture="many" />
      <LowSpaceSheet left={31_000_000} onContinue={nothing} onClose={nothing} />
    </>
  );
}
