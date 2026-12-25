import { headNameIn } from '@/services/duplicates/household-key';
import type { Named, Places } from '@/services/places/types';
import { isOld } from '@/services/record-store/draft-age';

import type { Chip, MemberWord } from './member-word';
import type { EntriesRead, Entry } from './read';

/** One line of My entries. */
export interface EntryLine extends MemberWord {
  readonly id: string;
  readonly kind: 'draft' | 'saved';
  /** As it is saved, or would be now. Null while there is none, and of a family that was erased. */
  readonly headName: string | null;
  /** The names of the village or ward. Null while there is none, or none that can be read. */
  readonly village: Named['names'] | null;
  /** Null of a household that was never saved. */
  readonly reference: string | null;
  /** When it was saved first, or when something was last given in the draft. */
  readonly at: string;
  /** Nothing was written in the draft for seven days. It is only shown so (S13). */
  readonly isOld: boolean;
  /** The household is saved, and this is a change of it that holds it back (S16). */
  readonly isChange: boolean;
}

export interface EntryList {
  /** How many stand under each chip, whichever is chosen. */
  readonly counts: Readonly<Record<Chip, number>>;
  readonly lines: readonly EntryLine[];
  /** There are more of them than these. */
  readonly hasMore: boolean;
}

export interface ListParts {
  readonly entries: Pick<EntriesRead, 'counts' | 'page'>;
  readonly places: Pick<Places, 'get'>;
  readonly now: Date;
}

/**
 * The names of villages, each asked for once: a member's households lie in few of them. A list of
 * places that cannot be opened keeps nobody from the households themselves.
 */
export function villageNames(places: Pick<Places, 'get'>) {
  const known = new Map<string, Promise<Named['names'] | null>>();
  return (id: string | null): Promise<Named['names'] | null> => {
    if (id === null) return Promise.resolve(null);
    const names =
      known.get(id) ??
      places.get(id).then(
        (place) => place?.names ?? null,
        () => null,
      );
    known.set(id, names);
    return names;
  };
}

function lineOf(entry: Entry, now: Date): Omit<EntryLine, 'village'> {
  if (entry.kind === 'draft') {
    const { id, at, draft } = entry;
    return {
      ...{ id, at, kind: 'draft', word: 'draft', withLeader: false, reference: null },
      ...{ headName: headNameIn(draft), isOld: isOld(draft, now), isChange: draft.baseRev > 0 },
    };
  }
  const { id, at, word, withLeader, headName, reference } = entry;
  return {
    ...{ id, at, kind: 'saved', word, withLeader, headName, reference },
    ...{ isOld: false, isChange: false },
  };
}

const villageIn = (entry: Entry): string | null =>
  entry.kind === 'draft' ? (entry.draft.place?.village_id ?? null) : entry.villageId;

/** The newest first, under one chip or all of them: the first `most` of them. */
export async function readList(
  { entries, places, now }: ListParts,
  chip: Chip | null,
  most: number,
): Promise<EntryList> {
  const counts = await entries.counts();
  const page = await entries.page(chip, null, most);
  const villageOf = villageNames(places);
  const villages = await Promise.all(page.entries.map((entry) => villageOf(villageIn(entry))));
  return {
    counts,
    lines: page.entries.map((entry, at) => ({
      ...lineOf(entry, now),
      village: villages[at] ?? null,
    })),
    hasMore: page.next !== null,
  };
}
