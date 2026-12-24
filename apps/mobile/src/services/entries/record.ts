import {
  dayInIndia,
  understands,
  type FormDefinition,
  type StoredVersion,
} from '@/services/form-engine';
import type { PlaceRow, Places } from '@/services/places/types';
import type { RecordStore } from '@/services/record-store/store';
import type { RecordContent } from '@/services/record-store/types';

import { memberWord, type Flags, type MemberWord } from './member-word';
import { flagsOf } from './read';

/** What the family has said, as the form draws it. */
export interface FamilySaid extends Pick<RecordContent, 'answers' | 'persons'> {
  readonly definition: FormDefinition;
  readonly atHome: RecordContent['at_home'];
  /** The day in India on which it was saved: on another day the form might ask for more. */
  readonly today: string;
}

/** A household that is saved, as its page shows it. */
export interface OpenedRecord extends MemberWord {
  readonly id: string;
  readonly reference: string;
  /** Null of a family that was erased. */
  readonly headName: string | null;
  /** Null where the list of places cannot be opened, or does not know it. */
  readonly place: PlaceRow | null;
  /** When its newest revision was saved. */
  readonly savedAt: string;
  readonly flags: Flags;
  /**
   * `summary`: the phone holds no more than what stands above (S17), or the family was erased.
   * `not_yet`: this app cannot draw the version of the form that it was saved on.
   */
  readonly said: FamilySaid | 'summary' | 'not_yet';
  /** The server does not have it yet, so it can be changed (sync-protocol, section 8). */
  readonly canChange: boolean;
  /** A change of it was begun, and holds it back until it is saved or given up (S16). */
  readonly isOpen: boolean;
}

export interface RecordParts {
  readonly records: Pick<RecordStore, 'entries' | 'readContent'>;
  /** Any version that the phone holds, whatever became of it since. */
  readonly forms: { readonly get: (versionNo: number) => StoredVersion | null };
  readonly places: Pick<Places, 'get'>;
}

/** Null where this phone holds no such household of who is signed in. */
export async function readRecord(
  { records, forms, places }: RecordParts,
  id: string,
): Promise<OpenedRecord | null> {
  const row = await records.entries.get(id);
  if (row === null) return null;
  const flags = flagsOf(row);
  const isErased = flags.server_status === 'erased';
  // Nothing of a family that was erased is shown, also while its bytes still wait to be trimmed.
  const isSummary = isErased || row.state === 'trimmed';
  const content = isSummary ? null : await records.readContent(id);
  const place = await places.get(row.villageId).catch(() => null);

  function said(): OpenedRecord['said'] {
    if (content === null) return 'summary';
    const definition = forms.get(content.form_version)?.definition;
    if (!understands(definition)) return 'not_yet';
    const { answers, persons, at_home: atHome, saved_at: savedAt } = content;
    return { definition, answers, persons, atHome, today: dayInIndia(new Date(savedAt)) };
  }
  return {
    ...memberWord(row.state, flags),
    ...{ id, reference: row.reference, headName: isErased ? null : row.headName, place },
    ...{ savedAt: row.lastSavedAt, flags, said: said(), isOpen: row.isOpen },
    canChange: row.state === 'saved',
  };
}
