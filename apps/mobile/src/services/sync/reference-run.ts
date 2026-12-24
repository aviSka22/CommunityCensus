import type { HeldDefinitions } from '@/services/form-engine/definitions/store';

import type { AnswerPart, CheckinAnswer } from './answer-part';
import { markersIn } from './checkin-markers';

/** The first structure in which a file holds versions of the form (S10). */
const FORMS_STRUCTURE = 3;

/**
 * A server that was put back to an earlier day counts its changes of the form on from there, and
 * gives numbers that the phone knows to others. So the phone asks for all of them again. The list of
 * places keeps its version: those numbers come with the list itself.
 */
export const applyFormsAnew: AnswerPart = async (transaction, { structure, epochBefore }) => {
  if (structure < FORMS_STRUCTURE) return;
  if ((await markersIn(transaction)).epoch <= epochBefore) return;
  await transaction.run('UPDATE form_state SET marker = 0');
};

/** Asks for what is new, page by page, and keeps each page as it comes. It never fails. */
type Fetch = (signal: AbortSignal) => Promise<unknown>;

export interface ReferenceParts {
  readonly forms: () => Pick<HeldDefinitions, 'marker' | 'inTestGroup' | 'canKeep' | 'beginAgain'>;
  /** The version that a form is begun on now. */
  readonly formInUse: () => number | null;
  /** The list of places on this phone. Null where it cannot be opened. */
  readonly places: () => Promise<{ readonly listId: string; readonly version: number } | null>;
  readonly fetchForms: Fetch;
  readonly fetchPlaces: Fetch;
}

/** What is held of the form and the lists for who is signed in, and what asks for the rest. */
export interface ReferenceRun extends Pick<ReferenceParts, 'formInUse'> {
  readonly placesVersion: () => Promise<number | null>;
  /** The server was put back to an earlier day. */
  beginAgain(): void;
  /** What the answer says is new, and nothing where it says so of nothing. It never fails. */
  fetchNew(answer: CheckinAnswer, signal: AbortSignal): Promise<void>;
}

/**
 * The form and the lists in the run (activity 13): they are asked for when the answer to the
 * check-in says that there is something new, and at no other time. The upload credential is told of
 * neither, so nothing is ever asked for on it.
 */
export function createReferenceRun(parts: ReferenceParts): ReferenceRun {
  const { forms, formInUse, fetchForms, fetchPlaces } = parts;
  const places = () => parts.places().catch(() => null);

  /** The marker of a server that has nothing new for this member is the phone's own. */
  function isFormNew({ reference, form_test_group: isInGroup }: CheckinAnswer): boolean {
    const { canKeep, marker, inTestGroup } = forms();
    if (!canKeep || !reference) return false;
    return reference.forms_marker !== marker() || (isInGroup ?? inTestGroup()) !== inTestGroup();
  }

  /** A server that was put back can name an earlier version until its list is loaded again. */
  async function isListNew({ reference }: CheckinAnswer): Promise<boolean> {
    const held = reference ? await places() : null;
    if (!reference || held === null) return false;
    const { list_id: listId, version } = reference.places;
    return listId === held.listId && version > held.version;
  }

  return {
    formInUse,
    placesVersion: async () => (await places())?.version ?? null,
    beginAgain: () => forms().beginAgain(),
    async fetchNew(answer, signal) {
      if (isFormNew(answer)) await fetchForms(signal);
      if (!signal.aborted && (await isListNew(answer))) await fetchPlaces(signal);
    },
  };
}
