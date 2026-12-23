import type { AnswerPart } from './answer-part';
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
