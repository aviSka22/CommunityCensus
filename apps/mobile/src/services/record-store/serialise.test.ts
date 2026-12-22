/** @jest-environment node */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import Ajv2020 from 'ajv/dist/2020';

import { normaliseForSave } from '@/services/text/normalise';

import { NotRecordable, recordBytes } from './serialise';
import type { RecordContent } from './types';

const REFERENCE = join(__dirname, '../../../../../data/reference');
const read = <T>(file: string) => JSON.parse(readFileSync(join(REFERENCE, file), 'utf8')) as T;

interface Vector {
  readonly name: string;
  readonly content: RecordContent;
  readonly bytes: string;
  readonly hash: string;
}
const vectors = read<Vector[]>('record-format/vectors/format-1.json');
const isFormatOne = new Ajv2020().compile(read<object>('record-format/format-1.schema.json'));
const vector = (name: string): Vector => {
  const found = vectors.find((one) => one.name === name);
  if (found === undefined) throw new Error(`There is no vector ${name}.`);
  return found;
};

describe('the vectors', () => {
  it('are 40', () => expect(vectors).toHaveLength(40));

  it.each(vectors)('$name: these bytes, this hash, and the schema agrees', (one) => {
    const bytes = recordBytes(one.content);
    expect(Buffer.from(bytes).toString('utf8')).toBe(one.bytes);
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(one.hash);
    expect([isFormatOne(JSON.parse(one.bytes)), isFormatOne.errors]).toEqual([true, null]);
  });
});

describe('the order of the answers', () => {
  /** Repeatable: the same numbers on every run. */
  let last = 7;
  const below = (limit: number) => {
    last = (last * 48_271) % 2_147_483_647;
    return last % limit;
  };
  function shuffled<T>(all: readonly T[]): T[] {
    const left = [...all];
    return all.map(() => left.splice(below(left.length), 1)[0] as T);
  }
  const isCodes = (value: unknown[]) => value.every((one) => typeof one === 'string');
  function inAnyOrder<T>(value: T): T {
    if (Array.isArray(value)) {
      return (isCodes(value) ? shuffled(value as unknown[]) : value.map(inAnyOrder)) as T;
    }
    if (typeof value !== 'object' || value === null) return value;
    return Object.fromEntries(
      shuffled(Object.entries(value)).map(([key, one]) => [key, inAnyOrder<unknown>(one)]),
    ) as T;
  }

  it('changes nothing, 1,000 times', () => {
    const { content } = vector('members');
    const full = {
      ...content,
      answers: { ...content.answers, q001: ['tractor', 'bullock', 'pump'], income_band: null },
      flags: ['large_family', 'age_order', 'head_under_18'],
    };
    const right = Buffer.from(recordBytes(full));
    const orders = new Set<string>();
    for (let time = 0; time < 1000; time += 1) {
      const turned = inAnyOrder(full);
      orders.add(JSON.stringify(turned));
      expect(right.equals(recordBytes(turned))).toBe(true);
    }
    expect(orders.size).toBe(1000);
  });
});

describe('what is not format 1', () => {
  const { content } = vector('members');
  const [person] = content.persons;
  const wrong: readonly [string, object, string][] = [
    ['a number with a part', { answers: { q1: 1.5 } }, 'record.answers.q1'],
    ['a number too large to be exact', { answers: { q1: 2 ** 53 } }, 'record.answers.q1'],
    ['true', { answers: { q1: true } }, 'record.answers.q1'],
    ['a key that is no code', { answers: { Synthetika: 'yes' } }, 'record.answers'],
    ['a choice taken twice', { answers: { q1: ['a', 'a'] } }, 'record.answers.q1'],
    ['a choice that is no code', { answers: { q1: ['a', 'B c'] } }, 'record.answers.q1.1'],
    [
      'a date with a time',
      { answers: { q1: { birth_date: '1954-02-28T00' } } },
      'record.answers.q1.birth_date',
    ],
    [
      'a birth date and an age',
      { answers: { q1: { birth_date: '1954-02-28', age: 73 } } },
      'record.answers.q1',
    ],
    [
      'an age below 0',
      { persons: [{ ...person, answers: { birth: { age: -1 } } }] },
      'record.persons.0.answers.birth.age',
    ],
    [
      'a person with a name beside the answers',
      { persons: [{ ...person, name: 'Synthetika' }] },
      'record.persons.0',
    ],
    [
      'a reading in degrees',
      { location: { lat_ud: 13.9, lon_ud: 75, accuracy_m: 1, at: content.saved_at } },
      'record.location.lat_ud',
    ],
    ['a reading and a reason', { location: { lat_ud: 1, reason: 'rule_off' } }, 'record.location'],
    ['a reason that is not one', { location: { reason: 'rain' } }, 'record.location.reason'],
    ['a time in another zone', { saved_at: '2027-03-08T11:16:03+05:30' }, 'record.saved_at'],
    ['another format', { format: 2 }, 'record.format'],
    [
      'a part that is missing',
      { place: { district_id: content.place.district_id } },
      'record.place.taluk_id',
    ],
    ['a part too many', { note: 'Synthetika' }, 'record'],
  ];

  it.each(wrong)('%s is refused, and the refusal says only where', (_what, change, where) => {
    const changed = { ...content, ...change } as RecordContent;
    expect(() => recordBytes(changed)).toThrow(new NotRecordable(where));
    // The schema refuses the same.
    expect(isFormatOne(JSON.parse(JSON.stringify(changed)))).toBe(false);
  });
});

it('refuses an answer that is undefined, which JSON would leave out as not asked', () => {
  const answers = { q1: undefined } as unknown as RecordContent['answers'];
  expect(() => recordBytes({ ...vector('plain').content, answers })).toThrow(
    new NotRecordable('record.answers.q1'),
  );
});

it('tidies a text that is tidy into itself', () => {
  for (const { content, bytes } of vectors) {
    const name = (JSON.parse(bytes) as RecordContent).answers['head_name'];
    if (typeof name !== 'string') continue;
    expect(normaliseForSave(name)).toBe(name);
    expect(normaliseForSave(content.answers['head_name'] as string)).toBe(name);
  }
});

describe('the question codes of the core form', () => {
  interface Question {
    readonly code: string;
    readonly scope: 'household' | 'member';
    readonly type: string;
    readonly options?: readonly string[];
    readonly asked_with?: { readonly question: string; readonly option: string };
  }
  const { questions } = read<{ questions: Question[] }>('forms/core-codes-v1.json');

  it('can each be written down, with every option', () => {
    const codes = questions.map(({ code }) => code);
    expect(new Set(codes).size).toBe(codes.length);
    for (const { code, options = [] } of questions) {
      expect(new Set(options).size).toBe(options.length);
      for (const written of [code, ...options]) expect(written).toMatch(/^[a-z][a-z0-9_]*$/);
      const bytes = recordBytes({
        ...vector('plain').content,
        answers: { [code]: [...options] },
      });
      expect(JSON.parse(Buffer.from(bytes).toString())).toMatchObject({
        answers: { [code]: [...options].sort() },
      });
    }
  });

  it('are those of Part 7 with its three additions', () => {
    const of = (scope: string) =>
      questions.filter((one) => one.scope === scope).map(({ code }) => code);
    expect(of('household')).toEqual([
      'consent_count',
      'consent_contact',
      'sub_community',
      'sub_community_other',
      'head_name',
      'mobile',
      'ration_card',
      'income_band',
      'house_ownership',
      'house_type',
      'land',
      'respondent',
    ]);
    expect(of('member')).toEqual([
      'name',
      'relation',
      'gender',
      'birth',
      'lives_where',
      'marital_status',
      'education',
      'studying',
      'study_class',
      'work',
      'own_mobile',
    ]);
    const community = questions.find(({ code }) => code === 'sub_community')?.options;
    expect([community?.length, community?.[0], community?.at(-1)]).toEqual([27, 'sc01', 'other']);
  });

  it('are asked with an answer that the file knows', () => {
    for (const { asked_with: earlier } of questions) {
      if (earlier === undefined) continue;
      const question = questions.find(({ code }) => code === earlier.question);
      expect(question?.options).toContain(earlier.option);
    }
  });
});
