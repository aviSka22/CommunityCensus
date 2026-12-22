import { useContext } from 'react';

import { ForcedStateContext } from '@/design-system/states/forced-state';
import { ConsentView } from '@/screens/collection/Consent';
import { HouseholdView } from '@/screens/collection/Household';
import { LowSpaceSheet } from '@/screens/collection/LowSpace';
import { MeetingView } from '@/screens/collection/Meeting';
import { PlaceView } from '@/screens/collection/Place';
import { ReviewView } from '@/screens/collection/Review';
import { SavedView } from '@/screens/collection/Saved';
import type { StepProps } from '@/screens/collection/StepPage';
import { HomeView } from '@/screens/home/Home';
import { useLanguage } from '@/i18n';
import type { CollectionState, Page, Trouble } from '@/services/collection';
import { list, type Place } from '@/services/places';
import type { Progress } from '@/services/sending';

import { nothing } from '../gallery/Example';
import { heads, nameOf, referenceOf } from '../gallery/family';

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

/** A form with every answer of a made-up family, changed by what the fixture is about. */
function useForm(page: Page, fixture: string, change: Partial<CollectionState> = {}): StepProps {
  const language = useLanguage();
  const [head] = heads;
  const form: CollectionState = {
    stage: 'form',
    page,
    atHome: 'yes',
    answers: {
      consent_count: 'yes',
      consent_contact: 'yes',
      sub_community: 'sc04',
      head_name: head === undefined ? '' : nameOf(head, language),
      // Ten digits that begin with 0 are no one's number.
      mobile: '0912345678',
      ration_card: 'bpl',
      income_band: 'not_said',
      house_ownership: 'own',
      land: 'upto_2_acres',
    },
    place: firstPlace(),
    problems: {},
    look: null,
    isChanging: false,
    trouble: TROUBLE[fixture] ?? null,
    isDeclined: false,
    reference: null,
    ...change,
  };
  const none = () => Promise.resolve();
  const flow: StepProps['flow'] = {
    followMember: nothing,
    meetAt: nothing,
    choose: nothing,
    type: nothing,
    leaveField: nothing,
    choosePlace: nothing,
    next: none,
    back: nothing,
    change: nothing,
    save: none,
    tryAgain: none,
    close: none,
  };
  return { form, flow, offline: false };
}

const NEW = { atHome: null, answers: {}, place: null } as const;

/** How the sending goes in the fixtures of Home that are about it. */
const PROGRESS: Readonly<Record<string, Progress>> = {
  sending: { isSending: true, stopped: null },
  failed: { isSending: false, stopped: 'failed' },
  'sign-in': { isSending: false, stopped: 'sign_in_needed' },
};

/**
 * `none`, `one` and `many` are counts; `declined` is Home after a family that did not agree. The
 * others, `sent` too, are how the sending goes.
 */
export function HomePage({ fixture }: CapturedScreenProps) {
  const all = { none: 0, declined: 0, one: 1 }[fixture] ?? 1204;
  // The strip is forced from outside; what Sync now says without a network is Home's own.
  const offline = useContext(ForcedStateContext) === 'offline';
  return (
    <HomeView
      counted={{ state: 'ready', all, waiting: fixture === 'sent' ? 0 : all }}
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
  const isMissing = fixture === 'missing';
  const change = isMissing ? { ...NEW, problems: { at_home: 'missing' as const } } : {};
  return <MeetingView {...useForm('meeting', fixture, fixture === 'new' ? NEW : change)} />;
}

export function ConsentPage({ fixture }: CapturedScreenProps) {
  const change: Record<string, Partial<CollectionState>> = {
    new: NEW,
    missing: { ...NEW, problems: { consent_count: 'missing', consent_contact: 'missing' } },
    declined: { answers: { consent_count: 'no' } },
  };
  return <ConsentView {...useForm('consent', fixture, change[fixture])} />;
}

export function PlacePage({ fixture }: CapturedScreenProps) {
  const isMissing = fixture === 'missing';
  const change = isMissing ? { ...NEW, problems: { place: 'missing' as const } } : {};
  return <PlaceView {...useForm('place', fixture, fixture === 'new' ? NEW : change)} />;
}

export function HouseholdPage({ fixture }: CapturedScreenProps) {
  const change: Record<string, Partial<CollectionState>> = {
    new: NEW,
    missing: {
      answers: { sub_community: 'other', mobile: '091234567' },
      problems: {
        sub_community_other: 'missing',
        head_name: 'missing',
        mobile: 'not_ten_digits',
        ration_card: 'missing',
      },
    },
    changing: { isChanging: true },
  };
  return <HouseholdView {...useForm('household', fixture, change[fixture])} />;
}

export function ReviewPage({ fixture }: CapturedScreenProps) {
  return (
    <ReviewView {...useForm('review', fixture, fixture === 'saving' ? { stage: 'saving' } : {})} />
  );
}

export function SavedPage() {
  return <SavedView reference={referenceOf(0)} offline={false} onNext={nothing} onDone={nothing} />;
}

export function LowSpacePage() {
  return (
    <>
      <HomePage fixture="many" />
      <LowSpaceSheet left={31_000_000} onContinue={nothing} onClose={nothing} />
    </>
  );
}
