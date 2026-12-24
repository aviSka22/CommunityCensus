/** @jest-environment node */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { LocationRule } from '@/services/record-store/types';

import { isOffEverywhere, ruleFor, STATE_ID, type Rules } from './rule';

const rows = readFileSync(
  join(__dirname, '../../../../../data/reference/places/area-ids.csv'),
  'utf8',
)
  .trim()
  .split('\n')
  .map((line) => line.split(','));
const idOf = (level: string, name: string): string =>
  rows.find(([one, district]) => one === level && district === name)?.[3] ?? '';
const MYSURU = idOf('district', 'Mysuru');
const HASSAN = idOf('district', 'Hassan');

type Told = Readonly<Record<string, LocationRule>>;
const told = (rules: Told): Rules => new Map(Object.entries(rules));

it('knows the state by the ID that it has in the list of places', () => {
  expect(rows.filter(([level]) => level === 'state')).toEqual([['state', '', '', STATE_ID, '1']]);
  expect(MYSURU).not.toBe(HASSAN);
});

describe('the rule for a place', () => {
  it.each([
    ['the one of its district', { [STATE_ID]: 'try', [MYSURU]: 'required' }, MYSURU, 'required'],
    ['that, also where it is Off', { [STATE_ID]: 'required', [MYSURU]: 'off' }, MYSURU, 'off'],
    ['that of the state for others', { [STATE_ID]: 'off', [MYSURU]: 'required' }, HASSAN, 'off'],
    ['that of the state before a choice', { [STATE_ID]: 'off', [MYSURU]: 'try' }, null, 'off'],
    ['Try where the state has none', { [MYSURU]: 'off' }, HASSAN, 'try'],
    ['Try where the server said nothing', {}, MYSURU, 'try'],
  ] as const)('is %s', (_which, rules, district, rule) => {
    expect(ruleFor(told(rules), district)).toBe(rule);
  });
});

it('is Off everywhere only where no household at all is looked for', () => {
  expect(isOffEverywhere(told({ [STATE_ID]: 'off' }))).toBe(true);
  expect(isOffEverywhere(told({ [STATE_ID]: 'off', [MYSURU]: 'off' }))).toBe(true);
  const looking: Told[] = [
    {},
    { [MYSURU]: 'off' },
    { [STATE_ID]: 'try', [MYSURU]: 'off' },
    { [STATE_ID]: 'off', [MYSURU]: 'try' },
    { [STATE_ID]: 'off', [HASSAN]: 'off', [MYSURU]: 'required' },
  ];
  for (const rules of looking) expect(isOffEverywhere(told(rules))).toBe(false);
});
