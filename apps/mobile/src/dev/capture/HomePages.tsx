import { useContext } from 'react';

import { ForcedStateContext } from '@/design-system/states/forced-state';
import { useLanguage } from '@/i18n';
import { HomeView, type HomeViewProps } from '@/screens/home/Home';
import { SyncDetailsView, type SyncDetailsViewProps } from '@/screens/home/SyncDetails';
import { UpdateView, type UpdateMode } from '@/screens/update/Update';
import type { HomeCounts, SyncDetails } from '@/services/entries/pages';

import { nothing } from '../gallery/Example';
import { nameOf, people, referenceOf } from '../gallery/family';

import type { CapturedScreenProps } from './screens';

const LAST_SYNC = '2027-03-08T05:46:03Z';
const AT_REST = {
  progress: { isSending: false, stopped: null },
  status: { paused: null, sessionOver: null },
} as const;
const NO_RUN = { ...AT_REST.status, isRunning: false, inFlight: [], nextRunAt: null };
const NO_UPDATE = { kind: 'none' } as const;
const STOPPED: UpdateMode = {
  ...{ kind: 'required', stopsOn: '2027-03-22', isStopped: true },
  ...{ told: 'stopped:9', isNew: false },
};
const REQUIRED: UpdateMode = { ...STOPPED, isStopped: false, told: 'required:9' };
const AVAILABLE: UpdateMode = { kind: 'available', build: 9, version: '1.2.0', isNew: true };

const counts = (own: number, change: Partial<HomeCounts> = {}): HomeCounts => ({
  ...{ own, waiting: 0, needAttention: 0, lastSyncAt: LAST_SYNC, othersWaiting: 0 },
  ...change,
});

/** What is on Home in the fixtures that have these names. In all others 38 families wait. */
const COUNTED: Readonly<Record<string, HomeCounts>> = {
  none: counts(0),
  declined: counts(0),
  one: counts(1, { waiting: 1, lastSyncAt: null }),
  sent: counts(1204),
  attention: counts(1204, { waiting: 38, needAttention: 2 }),
  others: counts(0, { othersWaiting: 5 }),
};
const HOME: Readonly<Record<string, Partial<HomeViewProps>>> = {
  unread: { counted: { state: 'error' } },
  declined: { isDeclined: true },
  sending: { progress: { isSending: true, stopped: null } },
  'sign-in': { progress: { isSending: false, stopped: 'sign_in_needed' } },
  'check-date': { progress: { isSending: false, stopped: 'certificate_date' } },
  'update-by-date': { update: REQUIRED },
  'update-available': { update: AVAILABLE },
  'too-old': { update: STOPPED, tooOld: { onUpdate: nothing } },
};

/** The fixture says what is on the phone, how the sending goes, or what is said of a newer app. */
export function HomePage({ fixture }: CapturedScreenProps) {
  const language = useLanguage();
  // The strip is forced from outside. That Home then gives no other reason is its own doing.
  const offline = useContext(ForcedStateContext) === 'offline';
  return (
    <HomeView
      counted={{ state: 'ready', read: COUNTED[fixture] ?? counts(1204, { waiting: 38 }) }}
      elsewhere={0}
      name={nameOf(people[4], language)}
      {...AT_REST}
      update={NO_UPDATE}
      tooOld={undefined}
      isDeclined={false}
      offline={offline}
      onAdd={nothing}
      onReadAgain={nothing}
      onOpen={nothing}
      slots={{}}
      {...HOME[fixture]}
    />
  );
}

type Waiting = SyncDetails['records'][number];

const waiting = (who: number, change: Partial<Waiting> = {}): Waiting => ({
  ...{ id: `r${who}`, reference: referenceOf(who), headName: null, villageId: '' },
  ...{ firstSavedAt: LAST_SYNC, state: 'saved', isHeld: false, isStuck: false },
  ...{ isChangeNotSent: false, serverStatus: null, isOpen: false, attempts: null },
  ...change,
});
const tried = (count: number, lastAnswer: string, nextAt: string | null = null) => ({
  attempts: { count, lastAnswer, nextAt },
});

/** One of each kind of row. */
const EACH: readonly Waiting[] = [
  waiting(0, tried(3, 'out_of_reach', '2027-03-08T06:16:00Z')),
  waiting(1, tried(1, 'busy')),
  waiting(2, { isStuck: true, ...tried(12, 'payload_hash') }),
  waiting(3, { isChangeNotSent: true, ...tried(2, 'sign_in') }),
  waiting(4, { isOpen: true }),
  waiting(5),
];
const SENT: SyncDetails = { waiting: 0, lastSyncAt: LAST_SYNC, records: [], kept: 0 };
const DETAILS: Readonly<Record<string, SyncDetails>> = {
  'all-sent': SENT,
  first: { ...SENT, waiting: 1, lastSyncAt: null, records: [waiting(5)] },
  kept: { ...SENT, waiting: 3, records: [waiting(5)], kept: 2 },
};
const SYNC: Readonly<Record<string, Partial<SyncDetailsViewProps>>> = {
  unread: { details: { state: 'error' } },
  sending: {
    progress: { isSending: true, stopped: null },
    status: { ...NO_RUN, isRunning: true, inFlight: ['r0', 'r1'] },
  },
  'sign-in': { progress: { isSending: false, stopped: 'sign_in_needed' } },
  'check-date': { progress: { isSending: false, stopped: 'certificate_date' } },
  failed: { progress: { isSending: false, stopped: 'failed' } },
  busy: { status: { ...NO_RUN, nextRunAt: '2027-03-08T06:16:00Z', paused: 'server_busy' } },
};

export function SyncDetailsPage({ fixture }: CapturedScreenProps) {
  const offline = useContext(ForcedStateContext) === 'offline';
  const read = DETAILS[fixture] ?? { ...SENT, waiting: EACH.length, records: EACH };
  return (
    <SyncDetailsView
      details={{ state: 'ready', read }}
      progress={AT_REST.progress}
      status={NO_RUN}
      offline={offline}
      onSync={nothing}
      onSignInAgain={nothing}
      onReadAgain={nothing}
      onBack={nothing}
      {...SYNC[fixture]}
    />
  );
}

const MODES: Readonly<Record<string, UpdateMode>> = {
  required: REQUIRED,
  stopped: STOPPED,
  newer: { kind: 'newer' },
};

/** `no-store` is the page after a store that did not open. */
export function UpdatePage({ fixture }: CapturedScreenProps) {
  const offline = useContext(ForcedStateContext) === 'offline';
  const mode = MODES[fixture] ?? AVAILABLE;
  return (
    <UpdateView
      mode={mode}
      offline={offline}
      link={fixture === 'no-store' ? 'https://example.org/communitycensus' : null}
      onUpdate={nothing}
      onContinue={mode.kind === 'newer' ? undefined : nothing}
      onBack={mode.kind === 'newer' ? undefined : nothing}
    />
  );
}
