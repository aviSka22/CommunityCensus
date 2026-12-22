import { inIndia } from '@/i18n/format/india';
import type { Answer } from '@/services/record-store/types';

/**
 * A date of birth or a stated age. The draft holds both when both were typed, and the date then as
 * it was typed: `1990-3-` lacks its day. A record holds one of them.
 */
export interface BirthOrAge {
  readonly birth_date?: string;
  readonly age?: number;
}

export const birthOrAgeOf = (answer: Answer | undefined): BirthOrAge =>
  typeof answer === 'object' && answer !== null && !('length' in answer) ? answer : {};

/** The day in India at this moment, on the phone's clock: "2026-12-22". */
export const dayInIndia = (moment: Date): string => inIndia(moment).toISOString().slice(0, 10);

const TYPED_DAY = /^(\d{4})-(\d{1,2})-(\d{1,2})$/;

/** Year, month and day as typed, `1990-3-5`, as they are written down; null for no real day. */
export function dayOf(typed: string): string | null {
  const [, year = 0, month = 0, day = 0] = TYPED_DAY.exec(typed)?.map(Number) ?? [];
  const real = new Date(Date.UTC(year, month - 1, day));
  const isReal =
    real.getUTCFullYear() === year && real.getUTCMonth() === month - 1 && real.getUTCDate() === day;
  return isReal ? real.toISOString().slice(0, 10) : null;
}

/**
 * Completed years on a day, or null where the age is not known. The date of birth counts before a
 * stated age, for it is the more exact; one that is not complete, not real or still to come does
 * not count at all. Who was born on 29 February is a year older on 1 March of a common year.
 */
export function ageOn(birthOrAge: Answer | undefined, today: string): number | null {
  const { birth_date: typed = '', age = null } = birthOrAgeOf(birthOrAge);
  const born = dayOf(typed);
  if (born === null || born > today) return age;
  const years = Number(today.slice(0, 4)) - Number(born.slice(0, 4));
  return today.slice(5) < born.slice(5) ? years - 1 : years;
}
