import { localStore } from '@/services/local-store';
import type { RecordStore } from '@/services/record-store/store';

import { enterHouseholds } from './enter-households';
import type { Section } from './sections';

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

/** The households on this phone by their state, and whether their bytes are what was saved. */
export const recordsSection: Section = {
  id: 'records',
  title: 'self_check.records',
  actions: [enterHouseholds],

  async lines() {
    const store = localStore.records();
    if (store === null) {
      return [{ id: 'member', words: 'self_check.signed_in', value: 'nobody', ok: null }];
    }
    const holdings = await readHoldings(store);
    // eslint-disable-next-line no-console
    console.info(holdingsForLog(holdings));
    const { records, byState, looked, verified, drafts } = holdings;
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
    ];
  },
};
