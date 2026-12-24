import { useContext } from 'react';

import { ForcedStateContext } from '@/design-system/states/forced-state';
import { useLanguage } from '@/i18n';
import { EntriesView, type EntriesViewProps } from '@/screens/entries/Entries';
import { GiveUpQuestion, RecordView, type RecordViewProps } from '@/screens/entries/Record';
import type { EntryLine, EntryList, OpenedRecord } from '@/services/entries/my-entries';
import { VERSION_1 } from '@/services/form-engine/testing';
import type { OwnEntriesState } from '@/services/own-entries';

import { nothing } from '../gallery/Example';
import { nameOf, people, referenceOf } from '../gallery/family';

import { LONG_VILLAGE, VILLAGES } from './places';
import type { CapturedScreenProps } from './screens';

const AT = '2027-03-08T05:46:03Z';
const NONE = { draft: 0, on_this_phone: 0, sent: 0, needs_attention: 0 };
const NOT_ASKED: OwnEntriesState = {
  ...{ elsewhere: null, entries: [], hasMore: false, at: null },
  ...{ isAsking: false, hasFailed: false },
};

/** One of each kind of household, and as many more as the numbers of the chips say. */
function useLines(): readonly EntryLine[] {
  const language = useLanguage();
  const line = (who: number, change: Partial<EntryLine>): EntryLine => ({
    ...{ id: `r${who}`, kind: 'saved', headName: nameOf(people[who], language), at: AT },
    ...{ village: LONG_VILLAGE.names, reference: referenceOf(who), word: 'sent' },
    ...{ withLeader: false, isOld: false, isChange: false },
    ...change,
  });
  const draft = { kind: 'draft', word: 'draft', reference: null } as const;
  return [
    line(0, { ...draft, isChange: true }),
    line(1, { ...draft, headName: null, village: null }),
    line(2, { word: 'needs_attention' }),
    line(3, { word: 'on_this_phone' }),
    line(4, { withLeader: true }),
    line(5, {}),
    line(6, { ...draft, at: '2027-02-20T11:05:00Z', isOld: true }),
    line(7, { headName: null }),
  ];
}

const ELSEWHERE: OwnEntriesState = {
  ...{ ...NOT_ASKED, elsewhere: 42, at: AT },
  entries: (['active', 'held', 'duplicate', 'withdrawn', 'erased'] as const).map((status, at) => ({
    ...{ id: `e${at}`, reference: `N2QD-${1042 - at}`, status, collectedOn: '2026-12-01' },
    village: (VILLAGES[at] ?? LONG_VILLAGE).names,
  })),
};

/**
 * `mixed` is what a phone in use holds, `narrowed` what needs attention, `elsewhere` a phone on
 * which the app was installed again, and `not-asked` one that the server did not answer.
 */
export function EntriesPage({ fixture }: CapturedScreenProps) {
  const all = useLines();
  const offline = useContext(ForcedStateContext) === 'offline';
  const counts = { draft: 3, on_this_phone: 38, sent: 1204, needs_attention: 1 };
  const listed = (lines: readonly EntryLine[]): Partial<EntriesViewProps> => ({
    list: { state: 'ready', read: { counts, lines, hasMore: false } satisfies EntryList },
  });
  const change: Readonly<Record<string, Partial<EntriesViewProps>>> = {
    mixed: listed(all),
    narrowed: { ...listed(all.slice(2, 3)), chip: 'needs_attention' },
    elsewhere: { elsewhere: ELSEWHERE },
    'not-asked': { ...listed(all.slice(3, 4)), elsewhere: { ...NOT_ASKED, hasFailed: true } },
    unread: { list: { state: 'error' } },
  };
  const isTooOld = useContext(ForcedStateContext) === 'too_old';
  return (
    <EntriesView
      list={{ state: 'ready', read: { counts: NONE, lines: [], hasMore: false } }}
      elsewhere={NOT_ASKED}
      chip={null}
      inFlight={[]}
      offline={offline}
      tooOld={isTooOld ? { onUpdate: nothing } : undefined}
      onChip={nothing}
      onOpen={nothing}
      onMore={nothing}
      onAskAgain={nothing}
      onReadAgain={nothing}
      onAdd={nothing}
      {...change[fixture]}
    />
  );
}

/** Of a family of two, in the language of the page, for every answer to be read. */
function useHousehold(): OpenedRecord {
  const language = useLanguage();
  const [head = '', spouse = ''] = people.map((person) => nameOf(person, language));
  const grownUp = { lives_where: 'here', marital_status: 'married', education: 'sslc' };
  return {
    ...{ id: 'r0', reference: referenceOf(0), headName: head, place: LONG_VILLAGE },
    ...{ savedAt: AT, word: 'on_this_phone', withLeader: false, canChange: true, isOpen: false },
    flags: { held: false, stuck: false, change_not_sent: false, server_status: null },
    said: {
      ...{ definition: VERSION_1, atHome: 'yes', today: '2027-03-08' },
      answers: {
        ...{ consent_count: 'yes', consent_contact: 'yes', sub_community: 'sc04' },
        // Ten digits that begin with 0 are no one's number.
        ...{ head_name: head, mobile: '0912345678', ration_card: 'bpl', income_band: 'not_said' },
        ...{ house_ownership: 'own', house_type: null, land: 'upto_2_acres', respondent: 'p1' },
      },
      persons: [
        {
          id: 'p1',
          answers: {
            ...{ name: head, relation: 'head', gender: 'female', birth: { age: 57 } },
            ...{ ...grownUp, work: 'own_farm', own_mobile: null },
          },
        },
        {
          id: 'p2',
          answers: {
            ...{ name: spouse, relation: 'spouse', gender: 'male', birth: { age: 50 } },
            ...{ ...grownUp, work: 'home', own_mobile: null },
          },
        },
      ],
    },
  };
}

const SENT = { word: 'sent', canChange: false } as const;
const ATTENTION = { word: 'needs_attention', withLeader: false } as const;
const flagged = (change: Partial<OpenedRecord['flags']>): Pick<OpenedRecord, 'flags'> => ({
  flags: { held: false, stuck: false, change_not_sent: false, server_status: null, ...change },
});
/** In what each fixture differs from a household that is still on this phone. */
const RECORDS: Readonly<Record<string, Partial<OpenedRecord>>> = {
  sent: SENT,
  trimmed: { ...SENT, said: 'summary' },
  held: { ...SENT, withLeader: true },
  stuck: { ...ATTENTION, ...flagged({ stuck: true }) },
  'change-not-sent': { ...SENT, ...ATTENTION, ...flagged({ change_not_sent: true }) },
  changing: { isOpen: true },
  'give-up': { isOpen: true },
};

export function RecordPage({ fixture }: CapturedScreenProps) {
  const household = useHousehold();
  const offline = useContext(ForcedStateContext) === 'offline';
  const read = fixture === 'not-here' ? null : { ...household, ...RECORDS[fixture] };
  const record: RecordViewProps['record'] =
    fixture === 'unread' ? { state: 'error' } : { state: 'ready', read };
  return (
    <>
      <RecordView
        record={record}
        isInFlight={fixture === 'sending'}
        doing={null}
        trouble={null}
        offline={offline}
        onChange={nothing}
        onGoOn={nothing}
        onGiveUp={nothing}
        onReadAgain={nothing}
        onBack={nothing}
      />
      {fixture !== 'give-up' ? null : (
        <GiveUpQuestion
          name={{ text: household.headName ?? '' }}
          onGiveUp={nothing}
          onKeep={nothing}
        />
      )}
    </>
  );
}
