import { CORE, headOf, mobileIn } from '@/services/form-engine';
import type { DraftContent } from '@/services/record-store/types';
import { comparisonKey } from '@/services/text/comparison-key';
import { normaliseForSave } from '@/services/text/normalise';

/** What two households are compared by, to see that they may be one family (master plan Part 7). */
export interface FamilyKey {
  /** Ten digits, or null where there are not so many yet. */
  readonly mobile: string | null;
  /** The name of the head as it would be saved now. */
  readonly headName: string | null;
  /** The same for one name that was typed in two ways. Only compared, and never shown. */
  readonly headKey: string | null;
}

/** The head has the name, or the household where nobody was made of it yet, as in a record. */
export function headNameIn({ answers, persons }: DraftContent): string | null {
  const typed = headOf(persons)?.answers[CORE.name] ?? answers[CORE.headName];
  const name = typeof typed === 'string' ? normaliseForSave(typed) : '';
  return name === '' ? null : name;
}

export function familyKeyOf(content: DraftContent): FamilyKey {
  const headName = headNameIn(content);
  return {
    mobile: mobileIn(content.answers[CORE.mobile]),
    headName,
    headKey: headName === null ? null : comparisonKey(headName) || null,
  };
}
