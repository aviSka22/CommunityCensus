import { CORE, headOf, type FormDefinition } from '@/services/form-engine';
import { isOld } from '@/services/record-store/draft-age';
import type { Places } from '@/services/places/types';
import type { Draft, Place } from '@/services/record-store/types';
import { normaliseForSave } from '@/services/text/normalise';

import { isBehind, isPage, stepNumber, type Page } from './pages';
import type { CollectionRecords, DraftLine, QuestionAt } from './types';

/** The head has the name, or the household where nobody was made of it yet. */
function headNameIn({ answers, persons }: Draft): string | null {
  const typed = headOf(persons)?.answers[CORE.name] ?? answers[CORE.headName];
  const name = typeof typed === 'string' ? normaliseForSave(typed) : '';
  return name === '' ? null : name;
}

/** The page that the form was left on. */
export const pageLeft = ({ position: { page } }: Draft): Page => (isPage(page) ? page : 'meeting');

/**
 * Where a household opens again: on its page, at the question that was answered last. Without the
 * yes of the family it opens on the notice and nowhere behind it. The family said No, that was cut
 * off before the village was confirmed, and its answers are not shown again.
 */
export function opensAt(
  draft: Draft,
  { consent: { count_question: count } }: FormDefinition,
): { readonly page: Page; readonly look: QuestionAt | null } {
  const page = pageLeft(draft);
  if (isBehind(page, 'consent') && draft.answers[count] !== 'yes') {
    return { page: 'consent', look: { at: count, person: null } };
  }
  const { page: stood, person, code } = draft.position;
  return { page, look: page === stood && code !== null ? { at: code, person } : null };
}

/** A list of places that cannot be opened keeps nobody from the household itself. */
const villageIn = (places: Pick<Places, 'get'>, { village_id: id }: Place) =>
  places.get(id).catch(() => null);

/** What the list says of a draft. Null for a version that this app cannot draw. */
export async function lineOf(
  draft: Draft,
  places: Pick<Places, 'get'>,
  now: Date,
  definition: FormDefinition | null,
): Promise<DraftLine> {
  const { recordId, baseRev, place, createdAt, updatedAt } = draft;
  const village = place === null ? null : await villageIn(places, place);
  const canOpen = definition !== null;
  return {
    id: recordId,
    headName: headNameIn(draft),
    village: village?.names ?? null,
    startedAt: createdAt,
    changedAt: updatedAt,
    step: stepNumber(canOpen ? opensAt(draft, definition).page : pageLeft(draft)),
    isOld: isOld(draft, now),
    canOpen,
    // Nobody gives up what they cannot look into first, and a saved household is never given up.
    canDiscard: canOpen && baseRev === 0,
  };
}

/**
 * The unfinished households, the newest first. A form in which nothing at all was given is none:
 * the app was ended on its first page. It goes, or is listed too where the phone cannot erase.
 */
export async function unfinishedIn(records: CollectionRecords): Promise<readonly Draft[]> {
  const unfinished: Draft[] = [];
  for (const draft of await records.listDrafts()) {
    const isGone =
      draft.atHome === null && (await records.eraseEmptyDraft(draft.recordId).catch(() => false));
    if (!isGone) unfinished.push(draft);
  }
  return unfinished;
}
