/** @jest-environment node */
import { familyKeyOf } from '@/services/duplicates/household-key';

import { familyNumber } from './families';
import { givenFamily, givenHousehold, type GivenHousehold } from './fill-form';

const named = (name: string) => givenFamily(name)!;
const keyOf = ({ answers }: GivenHousehold) => familyKeyOf({ answers, persons: [] });

it('begin with those of the fixtures, and go on with others who live in the same way', () => {
  const [one, other] = [givenHousehold(3), givenHousehold(23)];
  expect(one.answers).toMatchObject({ head_name: 'ಕೆ. ಲೋಕೇಶ', mobile: '0737897144' });
  expect(other.answers).toEqual({
    ...one.answers,
    ...{ head_name: 'ಎ. ಕೆ. ಲೋಕೇಶ', mobile: '0745551465' },
  });
  expect(other).toEqual({ ...one, answers: other.answers });
  expect(named('family-of-five-0')).toEqual(named('family-of-five'));
  const seventh = named('family-of-five-7');
  expect(seventh).toEqual({ ...named('family-of-five'), answers: seventh.answers });
  expect(givenFamily('family-of-seven-7')).toBeNull();
  expect(() => familyNumber(0, [])).toThrow('There is no family 0.');
});

/** As many as no phone of a flow holds: hundreds of kills, each with a household of its own. */
it('are never one that the app would ask about, however many a phone holds', () => {
  const all = Array.from({ length: 2000 }, (_, number) => [
    givenHousehold(number),
    named(`family-of-five-${number}`),
    named(`family-of-sixteen-${number}`),
  ]).flat();
  const keys = all.map(keyOf);
  expect(new Set(keys.map(({ mobile }) => mobile)).size).toBe(6000);
  expect(new Set(keys.map(({ headKey }) => headKey)).size).toBe(6000);
  expect(keys.every(({ mobile }) => /^0\d{9}$/.test(`${mobile}`))).toBe(true);
});
