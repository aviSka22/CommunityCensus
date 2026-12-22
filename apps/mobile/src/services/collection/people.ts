import { ADULT, ageOn, CORE, HEAD, type Question } from '@/services/form-engine';
import type { Person } from '@/services/record-store/types';

/**
 * Whom "Who is answering" lists: the members of 18 or over (Part 9), and everyone where nobody
 * is, as in a household that a child is the head of (D3).
 */
export function whoCanAnswer<Someone extends Person>(
  persons: readonly Someone[],
  today: string,
): readonly Someone[] {
  const adults = persons.filter(({ answers }) => (ageOn(answers[CORE.birth], today) ?? 0) >= ADULT);
  return adults.length === 0 ? persons : adults;
}

/** The first person alone can be the head, so that the name in the household's step is theirs. */
export const leftOut =
  (persons: readonly Person[]) =>
  ({ code }: Question, person: string | null): readonly string[] =>
    code === CORE.relation && person !== persons[0]?.id ? [HEAD] : [];
