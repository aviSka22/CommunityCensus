/**
 * `place-step` (S14): the place of the last household stands in the next one. A place that is only
 * half chosen keeps the member on its page, and from Review it keeps the household from being saved.
 * A village that is found by its name brings the hobli that it lies in.
 */
import type { Place } from '@/services/record-store/types';

import { asPattern, begin, type Setting, type Texts } from './enrol.ts';
import {
  agree,
  flow,
  levelsOf,
  toMembers,
  upToReview,
  type Flow,
  type Household,
} from './household.ts';

/** Bilivadi, a village of the made-up list. It has not even its district with the twenty families. */
export const ELSEWHERE: Place = {
  district_id: 'b9c23756-aa65-4dd0-beea-3ce8d4748526',
  taluk_id: 'a6508a54-259d-4610-a74d-05b7c5ac3c14',
  hobli_id: 'd187b355-284c-4ccc-927c-7c9aa868147b',
  village_id: 'bb2d7ce0-c26a-4e24-9e11-adf371ce2cc1',
};

/** The first two of the twenty families are saved, and Home counts `count` then. */
export function placeStep(
  [first, second]: readonly [Household, Household],
  count: number,
  setting: Setting,
  texts: Texts,
): readonly Flow[] {
  const { language } = setting;
  const last = levelsOf(first.place, texts, language);
  const other = levelsOf(ELSEWHERE, texts, language);
  const pick = (level: string, OPTION: string) => flow('pick', { FIELD: `place-${level}`, OPTION });
  /** The reason stands beside the first row that is empty. */
  const stopped = (level: string, BUTTON = 'next') =>
    flow('stopped', {
      CHECK: `place-${level}-${language}`,
      PAGE: 'place',
      FIELD: `place-${level}`,
      BUTTON,
      TEXT: asPattern(texts.text('place.missing', language)),
    });
  return [
    ...begin(setting, texts),
    flow('filled', { FAMILY: '0', HOW: 'until=review', AT: 'review' }),
    flow('save', { COUNT: `${count - 1}` }),

    agree(second),
    flow('place-stands', { NAME: last.NAME, HOBLI_NAME: last.HOBLI_NAME }),
    pick('district', other.DISTRICT),
    stopped('taluk'),
    pick('taluk', other.TALUK),
    stopped('village'),
    flow('place-change', other),
    ...upToReview(second, undefined, toMembers),

    flow('review-change', { CODE: 'place', PAGE: 'place' }),
    pick('district', last.DISTRICT),
    flow('back', { PAGE: 'review' }),
    stopped('taluk', 'save'),
    flow('levels', other),
    flow('go-on', { PAGE: 'review' }),
    flow('save', { COUNT: `${count}` }),
  ];
}
