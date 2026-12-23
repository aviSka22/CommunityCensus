import { useContext } from 'react';

import { ForcedStateContext } from '@/design-system/states/forced-state';
import { ConsentView } from '@/screens/collection/Consent';
import { AddedView, HouseholdView } from '@/screens/collection/Household';
import { LowSpaceSheet } from '@/screens/collection/LowSpace';
import { MeetingView } from '@/screens/collection/Meeting';
import { MembersView, RemoveQuestion } from '@/screens/collection/Members';
import { PlaceView } from '@/screens/collection/Place';
import { RespondentView } from '@/screens/collection/Respondent';
import { ReviewView } from '@/screens/collection/Review';
import { SavedView } from '@/screens/collection/Saved';
import type { StepProps } from '@/screens/collection/StepPage';
import { HomeView } from '@/screens/home/Home';
import { useLanguage, type TextKey } from '@/i18n';
import {
  AT_HOME,
  PLACE,
  softIn,
  type CollectionState,
  type Page,
  type Trouble,
} from '@/services/collection';
import type { HardProblem } from '@/services/form-engine';
import { ALL_TYPES, VERSION_1 } from '@/services/form-engine/testing';
import { list, type Place } from '@/services/places';
import type { Answers, DraftPerson } from '@/services/record-store/types';
import type { Progress } from '@/services/sending';

import { nothing } from '../gallery/Example';
import { nameOf, people, referenceOf } from '../gallery/family';

import type { CapturedScreenProps } from './screens';

/** What the fixtures `not-started`, `not-kept`, `not-erased`, `not-saved` and `full` say went wrong. */
const TROUBLE: Readonly<Record<string, Trouble>> = {
  'not-started': { at: 'start', isFull: false },
  'not-kept': { at: 'answer', isFull: false },
  'not-erased': { at: 'decline', isFull: false },
  'not-saved': { at: 'save', isFull: false },
  full: { at: 'save', isFull: true },
};

/** The first place of each level of the made-up list. */
function firstPlace(): Place {
  const first = (level: Parameters<typeof list>[0], parent: string | null) =>
    list(level, parent)[0]?.id ?? '';
  const district = first('district', null);
  const taluk = first('taluk', district);
  const hobli = first('hobli', taluk);
  return {
    district_id: district,
    taluk_id: taluk,
    hobli_id: hobli,
    village_id: first('village', hobli),
  };
}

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

/** A form with every answer of a made-up family, changed by what the fixture is about. */
function useForm(page: Page, fixture: string, change: Partial<CollectionState> = {}): StepProps {
  const persons = usePeople(FAMILY);
  const form: CollectionState = {
    stage: 'form',
    page,
    definition: VERSION_1,
    today: TODAY,
    atHome: 'yes',
    place: firstPlace(),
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
  const none = () => Promise.resolve();
  const flow: StepProps['flow'] = {
    lookups: {},
    meetAt: nothing,
    choosePlace: nothing,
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
    tryAgain: none,
  };
  return { form, flow, offline: false };
}

const NEW = { atHome: null, answers: {}, persons: [], place: null } as const;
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

export function ConsentPage({ fixture }: CapturedScreenProps) {
  const change: Record<string, Partial<CollectionState>> = {
    new: NEW,
    missing: { ...NEW, ...at('consent_count') },
    declined: { answers: { consent_count: 'no' } },
  };
  return <ConsentView {...useForm('consent', fixture, change[fixture])} />;
}

export function PlacePage({ fixture }: CapturedScreenProps) {
  const change: Record<string, Partial<CollectionState>> = {
    new: NEW,
    missing: { ...NEW, problems: [missing(PLACE, 'place.missing')] },
  };
  return <PlaceView {...useForm('place', fixture, change[fixture])} />;
}

export function HouseholdPage({ fixture }: CapturedScreenProps) {
  const change: Record<string, Partial<CollectionState>> = {
    new: NEW,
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
  const { toAsk } = softIn(form, flow.lookups);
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
