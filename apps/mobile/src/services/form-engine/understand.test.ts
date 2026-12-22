/** @jest-environment node */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import Ajv2020 from 'ajv/dist/2020';

import versionOne from '../../../../../data/reference/forms/form-v0001.json';

import allTypes from './fixtures/form-all-types.json';
import hidesMandatory from './fixtures/form-condition-hides-mandatory.json';
import mandatoryChange from './fixtures/form-mandatory-change-v2.json';
import newerFormat from './fixtures/form-newer-format.json';
import { QUESTION_TYPES, type FormDefinition } from './types';
import { newerNotUnderstood, understands, usableVersion, type StoredVersion } from './understand';

const FORMS = join(__dirname, '../../../../../data/reference/forms');
const read = (file: string) => JSON.parse(readFileSync(join(FORMS, file), 'utf8')) as unknown;
const isFormatOne = new Ajv2020().compile(read('format-1.schema.json') as object);
const files = readdirSync(FORMS).filter((file) => /^form-v\d{4}\.json$/.test(file));

describe('what is understood', () => {
  it.each<[string, unknown]>([
    ...files.map((file): [string, unknown] => [file, read(file)]),
    ['form-all-types', allTypes],
    ['form-condition-hides-mandatory', hidesMandatory],
    ['form-mandatory-change-v2', mandatoryChange],
  ])('%s, and the schema of the format agrees', (_, file) => {
    expect(understands(file)).toBe(true);
    expect([isFormatOne(file), isFormatOne.errors]).toEqual([true, null]);
  });

  it('version 1 is among them, and one form has every type of question', () => {
    expect(files).toContain('form-v0001.json');
    expect(new Set(allTypes.questions.map(({ type }) => type))).toEqual(new Set(QUESTION_TYPES));
  });
});

type Row = Record<string, unknown>;
/** The form of all types with one thing changed. */
function changed(change: (form: Row, question: (code: string) => Row) => void): unknown {
  const form = structuredClone(allTypes) as unknown as Row & { questions: Row[] };
  change(form, (code) => {
    const found = form.questions.find((one) => one.code === code);
    if (found === undefined) throw new Error(`The form has no question ${code}.`);
    return found;
  });
  return form;
}
const condition = (question: string, option: string, when = 'has') => ({ question, when, option });

describe('what is not understood', () => {
  it.each<[string, unknown]>([
    ['a newer format', newerFormat],
    ['nothing', undefined],
    ['null', null],
    ['a text', 'form'],
    ['a list', [versionOne]],
    ['an empty object', {}],
    ['the number of a newer format alone', changed((form) => (form.format = 2))],
    ['a key that this build does not know', changed((form) => (form.sections = []))],
    [
      'a key that every object answers to',
      changed((_, one) => Object.assign(one('mobile'), { constructor: {} })),
    ],
    ['no questions', changed((form) => (form.questions = []))],
    ['no list of sub-communities', changed((form) => (form.lists = {}))],
    ['a type that is not known', changed((_, one) => (one('q004').type = 'long_text'))],
    ['a type that is a word of the language', changed((_, one) => (one('q004').type = 'toString'))],
    ['a step that is not known', changed((_, one) => (one('mobile').step = 'income'))],
    ['a question in the place step', changed((_, one) => (one('mobile').step = 'place'))],
    ['a step on a question of the member', changed((_, one) => (one('birth').step = 'members'))],
    ['an age on a question of the household', changed((_, one) => (one('q005').ask_age = {}))],
    ['a scope that is not known', changed((_, one) => (one('mobile').scope = 'village'))],
    ['a key of a question', changed((_, one) => (one('mobile').hint = 'Ten digits'))],
    ['a label in one language', changed((_, one) => (one('mobile').label = { en: 'Mobile' }))],
    ['a label that is empty', changed((_, one) => (one('mobile').label = { en: 'M', kn: ' ' }))],
    ['two conditions', changed((_, one) => (one('q004').condition = [condition('q002', 'none')]))],
    [
      'a condition of another form',
      changed((_, one) => (one('q004').condition = condition('q002', 'none', 'more_than'))),
    ],
    [
      'a condition on a question that is not there',
      changed((_, one) => (one('q004').condition = condition('q099', 'yes'))),
    ],
    [
      'a condition on an option that is not there',
      changed((_, one) => (one('q004').condition = condition('q002', 'aeroplane'))),
    ],
    [
      'a condition on a question without options',
      changed((_, one) => (one('q004').condition = condition('mobile', 'yes'))),
    ],
    [
      'a condition on a question that comes later',
      changed((_, one) => (one('q002').condition = condition('q001', 'tap'))),
    ],
    [
      'a condition on itself',
      changed((_, one) => (one('q002').condition = condition('q002', 'none'))),
    ],
    [
      'a condition of the household on an answer of a person',
      changed((_, one) => (one('respondent').condition = condition('relation', 'head'))),
    ],
    ['one code twice', changed((_, one) => (one('q004').code = 'q003'))],
    [
      'one option twice',
      changed((_, one) => {
        const [first] = one('q001').options as Row[];
        one('q001').options = [first, first];
      }),
    ],
    ['a choice without options', changed((_, one) => delete one('q001').options)],
    [
      'options where none belong',
      changed((_, one) => (one('mobile').options = one('q001').options)),
    ],
    [
      'a flag that says false',
      changed(
        (_, one) =>
          ((one('q001').options as Row[])[0] = {
            code: 'tap',
            kn: 'ನಲ್ಲಿ',
            en: 'Tap',
            retired: false,
          }),
      ),
    ],
    [
      'a consent question that is not in the consent step',
      changed((form) => ((form.consent as Row).count_question = 'q006')),
    ],
  ])('%s', (_, file) => expect(understands(file)).toBe(false));
});

describe('the version for a new form', () => {
  const NOW = new Date('2027-03-08T06:00:00Z');
  const version = (
    versionNo: number,
    definition: unknown = { ...(versionOne as FormDefinition), version_no: versionNo },
    startsAt: string | null = '2027-01-01T00:00:00Z',
    status: StoredVersion['status'] = 'published',
  ): StoredVersion => ({ versionNo, status, startsAt, definition });
  const used = (...versions: StoredVersion[]) =>
    usableVersion({ versions: () => versions }, NOW).versionNo;

  it('is the newest that has started, in whatever order the store gives them', () => {
    expect(used(version(1))).toBe(1);
    expect(used(version(2), version(3), version(1))).toBe(3);
    expect(used(version(1), version(10), version(9))).toBe(10);
    expect(used(version(1), version(2, undefined, '2027-03-08T06:00:00Z'))).toBe(2);
    expect(used(version(1), version(2, undefined, '2027-03-08T06:00:01Z'))).toBe(1);
    expect(used(version(1), version(2, undefined, null))).toBe(1);
    // The moment is one moment, whichever zone it is written in.
    expect(used(version(1), version(2, undefined, '2027-03-08T11:30:00+05:30'))).toBe(2);
  });

  it('is never one that was withdrawn', () => {
    expect(used(version(1), version(2, undefined, undefined, 'withdrawn'))).toBe(1);
  });

  it('is one in testing on the phones that were given it', () => {
    expect(used(version(1), version(2, undefined, null, 'testing'))).toBe(2);
  });

  it('is the one before a version that this build does not understand: 0 forms blocked', () => {
    const unknown = [newerFormat, null, 'broken', { ...versionOne, format: 7 }];
    const opened = unknown.map((definition, at) =>
      used(version(1), version(2), version(at + 3, definition)),
    );
    expect(opened).toEqual([2, 2, 2, 2]);
  });

  it('leaves the newer ones that wait for a newer app to be told of', () => {
    const waiting = (...versions: StoredVersion[]) =>
      newerNotUnderstood({ versions: () => versions }, NOW);
    expect(waiting(version(1), version(2))).toEqual([]);
    expect(waiting(version(4, newerFormat), version(1, newerFormat), version(2))).toEqual([4]);
    // One that is understood and has not begun waits for its day, not for an app.
    expect(waiting(version(1), version(2, undefined, '2030-01-01T00:00:00Z'))).toEqual([]);
    // Nobody will ever use one that was withdrawn.
    expect(waiting(version(1), version(2, newerFormat, undefined, 'withdrawn'))).toEqual([]);
  });

  it('is the oldest one on a phone whose clock is years behind, or with everything withdrawn', () => {
    const later = '2030-01-01T00:00:00Z';
    expect(used(version(2, undefined, later), version(1, undefined, later))).toBe(1);
    expect(used(version(1, undefined, undefined, 'withdrawn'))).toBe(1);
  });

  it('tells the difference from a phone without any version, which cannot happen', () => {
    expect(() => used()).toThrow('No version of the form is understood.');
    expect(() => used(version(1, newerFormat))).toThrow('No version of the form is understood.');
  });
});
