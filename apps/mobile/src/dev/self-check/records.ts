import { localStore } from '@/services/local-store';
import type { RecordStore } from '@/services/record-store/store';
import type { RecordContent } from '@/services/record-store/types';

import { shortHash } from '../hash';
import { tellDriver } from '../to-driver';

import { enterHouseholds, fillPhone } from './enter-households';
import { searchForMarker } from './search';
import type { Line, Section } from './sections';
import { markStructure } from './structure';

const STATES = ['saved', 'received', 'held', 'secured', 'trimmed'] as const;

/** What the phone holds for the member who is signed in: numbers and the names of steps only. */
export interface Holdings {
  readonly records: number;
  readonly byState: Awaited<ReturnType<RecordStore['countByState']>>;
  /** The revisions whose bytes were hashed again, and those that still have their hash. */
  readonly looked: number;
  readonly verified: number;
  /** The step at which each unfinished form stands. */
  readonly drafts: readonly string[];
}

export async function readHoldings(
  store: Pick<RecordStore, 'countByState' | 'listDrafts' | 'verifyAllHashes'>,
): Promise<Holdings> {
  const { looked, wrong } = await store.verifyAllHashes();
  const byState = await store.countByState();
  return {
    records: STATES.reduce((sum, state) => sum + byState[state], 0),
    byState,
    looked,
    verified: looked - wrong.length,
    drafts: (await store.listDrafts()).map(({ step }) => step),
  };
}

/** `e2e/form/run.ts` reads this one. */
export const holdingsForLog = ({ records, verified, drafts }: Holdings) =>
  `store ${records} ${verified} ${drafts.join(',') || 'none'}`;

type Newest = Pick<RecordContent, 'form_version' | 'location' | 'flags'>;

/**
 * What the bytes of the newest household say of the form it was given on, which checks the member
 * has passed, and why it has no location where it has none. Codes only, and never where it is.
 */
async function readNewest(store: Pick<RecordStore, 'listRecords' | 'readRevision'>) {
  const [newest] = await store.listRecords();
  if (newest === undefined) return null;
  const revision = await store.readRevision(newest.id, newest.latestRev);
  if (revision === null) return null;
  const said: unknown = JSON.parse(new TextDecoder().decode(revision.bytes));
  return said as Newest;
}
const locationIn = ({ location }: Newest): string =>
  'reason' in location ? location.reason : 'reading';

/**
 * Each unfinished form, the newest first: its ID, and a hash that is another one as soon as
 * anything was given in it, be it only the time (S13). What the phone finds by itself is left out:
 * it comes at any moment while a form is open (S15).
 */
const draftLines = async (store: Pick<RecordStore, 'listDrafts'>): Promise<Line[]> =>
  (await store.listDrafts()).map((draft, at) => {
    const given = JSON.stringify({ ...draft, location: null, onlineCheck: null });
    return {
      id: `draft-${at + 1}`,
      words: 'self_check.draft',
      value: `${draft.recordId} ${shortHash(given)}`,
      ok: null,
    };
  });

/** How many families of a village did not agree, by its ID. No screen of the app itself shows it. */
const declinedIn = async (store: Pick<RecordStore, 'declinedTally'>): Promise<string> =>
  (await store.declinedTally()).map(({ villageId, count }) => `${villageId} ${count}`).join(', ');

/** The households on this phone by their state, and whether their bytes are what was saved. */
export const recordsSection: Section = {
  id: 'records',
  title: 'self_check.records',
  actions: [enterHouseholds, fillPhone, searchForMarker, ...markStructure],

  async lines() {
    const store = localStore.records();
    if (store === null) {
      return [{ id: 'member', words: 'self_check.signed_in', value: 'nobody', ok: null }];
    }
    const holdings = await readHoldings(store);
    tellDriver(holdingsForLog(holdings));
    const { records, byState, looked, verified, drafts } = holdings;
    const newest = await readNewest(store);
    return [
      { id: 'all', words: 'self_check.all', value: `${records}`, ok: null },
      ...STATES.map((state) => ({
        id: state,
        words: `self_check.state_${state}` as const,
        value: `${byState[state]}`,
        ok: null,
      })),
      {
        id: 'verified',
        words: 'self_check.verified',
        value: `${verified} of ${looked}`,
        ok: verified === looked,
      },
      { id: 'drafts', words: 'self_check.drafts', value: drafts.join(', ') || 'none', ok: null },
      ...(await draftLines(store)),
      {
        id: 'declined',
        words: 'self_check.declined',
        value: (await declinedIn(store)) || 'none',
        ok: null,
      },
      {
        id: 'newest-form',
        words: 'self_check.newest_form',
        value: newest === null ? 'none' : `${newest.form_version}`,
        ok: null,
      },
      {
        id: 'newest-flags',
        words: 'self_check.newest_flags',
        value: newest?.flags.join(', ') || 'none',
        ok: null,
      },
      {
        id: 'newest-location',
        words: 'self_check.newest_location',
        value: newest === null ? 'none' : locationIn(newest),
        ok: null,
      },
    ];
  },
};
