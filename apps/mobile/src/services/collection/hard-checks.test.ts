/** @jest-environment node */
import { PLACE } from '@/services/record-store/testing';
import type { Answers } from '@/services/record-store/types';

import type { Page } from './fixed-form';
import { problemsOn, type Filled, type Problems } from './hard-checks';

const FAMILY: Answers = {
  consent_count: 'yes',
  consent_contact: 'no',
  sub_community: 'sc04',
  head_name: 'ರಮೇಶ',
  mobile: '0912345678',
  ration_card: 'not_said',
};
const FILLED: Filled = { atHome: 'no', answers: FAMILY, place: PLACE };
const answering = (change: Answers): Filled => ({ ...FILLED, answers: { ...FAMILY, ...change } });

describe('the hard checks', () => {
  const cases: [string, Page, Filled, Problems][] = [
    ['no meeting place', 'meeting', { ...FILLED, atHome: null }, { at_home: 'missing' }],
    [
      'neither answer to the notice',
      'consent',
      { ...FILLED, answers: {} },
      { consent_count: 'missing', consent_contact: 'missing' },
    ],
    ['one answer', 'consent', answering({ consent_contact: null }), { consent_contact: 'missing' }],
    [
      'a family that does not agree is asked nothing more',
      'consent',
      { ...FILLED, answers: { consent_count: 'no' } },
      {},
    ],
    ['no place', 'place', { ...FILLED, place: null }, { place: 'missing' }],
    [
      'nothing about the family',
      'household',
      { ...FILLED, answers: {} },
      { sub_community: 'missing', head_name: 'missing', mobile: 'missing', ration_card: 'missing' },
    ],
    [
      'Other without its name',
      'household',
      answering({ sub_community: 'other' }),
      { sub_community_other: 'missing' },
    ],
    ['a name of spaces', 'household', answering({ head_name: ' \n ' }), { head_name: 'missing' }],
    ['nine digits', 'household', answering({ mobile: '091234567' }), { mobile: 'not_ten_digits' }],
    [
      'eleven digits',
      'household',
      answering({ mobile: '09123456789' }),
      { mobile: 'not_ten_digits' },
    ],
    ['everything that is required', 'household', FILLED, {}],
    [
      'a name of Other that is not asked for any more',
      'household',
      answering({ sub_community_other: null }),
      {},
    ],
    ['every page filled in', 'review', FILLED, {}],
  ];
  it.each(cases)('%s', (_what, page, filled, problems) => {
    expect(problemsOn(page, filled)).toEqual(problems);
  });

  it('names them in the order in which they are asked', () => {
    expect(Object.keys(problemsOn('household', { ...FILLED, answers: {} }))).toEqual([
      'sub_community',
      'head_name',
      'mobile',
      'ration_card',
    ]);
  });
});
