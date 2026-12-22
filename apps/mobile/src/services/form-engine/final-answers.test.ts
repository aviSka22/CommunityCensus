/** @jest-environment node */
import { recordBytes } from '@/services/record-store/serialise';
import type { RecordContent } from '@/services/record-store/types';

import { checkAll } from './checks';
import { finalAnswers } from './final-answers';
import {
  ALL_TYPES,
  answered,
  FAMILY,
  given,
  HIDES_MANDATORY,
  person,
  TODAY,
  TWELVE,
  VERSION_1,
} from './testing';
import type { FormDefinition, Given } from './types';
import { buildView } from './view';

const final = (definition: FormDefinition, draft: Given) =>
  finalAnswers(definition, draft, TODAY, []);

describe('not asked and not answered', () => {
  it('holds null for a question that was asked and left open', () => {
    const { answers, persons } = final(VERSION_1, FAMILY);
    expect(answers).toHaveProperty('income_band', null);
    expect(answers).toHaveProperty('land', null);
    expect(persons.p1).toHaveProperty('own_mobile', null);
  });

  it('does not hold a question that was not asked, whatever the draft keeps for it', () => {
    const draft = answered(
      answered(FAMILY, null, 'sub_community_other', 'kept'),
      'p1',
      'study_class',
      'class_01',
    );
    const { answers, persons } = final(VERSION_1, draft);
    expect(answers).not.toHaveProperty('sub_community_other');
    expect(persons.p1).not.toHaveProperty('studying');
    expect(persons.p1).not.toHaveProperty('study_class');
    // It is back as soon as the question is.
    const other = final(VERSION_1, answered(draft, null, 'sub_community', 'other'));
    expect(other.answers.sub_community_other).toBe('kept');
  });

  it('leaves out a mandatory question that is hidden', () => {
    const draft = given(
      { consent_count: 'yes', consent_contact: 'yes', q001: 'no', q002: 'yes', q003: 2 },
      person('p1', { relation: 'head', q004: 'yes' }),
    );
    expect(final(HIDES_MANDATORY, draft)).toEqual({
      answers: { consent_count: 'yes', consent_contact: 'yes', q001: 'no' },
      persons: { p1: { relation: 'head' } },
      flags: [],
    });
  });

  it('holds exactly what is asked, for every form', () => {
    for (const definition of [VERSION_1, ALL_TYPES, HIDES_MANDATORY]) {
      const { steps, members } = buildView(definition, TWELVE, TODAY);
      const { answers, persons } = final(definition, TWELVE);
      expect(Object.keys(answers)).toEqual(
        steps.flatMap(({ questions }) => questions.map(({ code }) => code)),
      );
      expect(Object.entries(persons).map(([id, own]) => [id, Object.keys(own)])).toEqual(
        members.map(({ id, questions }) => [id, questions.map(({ code }) => code)]),
      );
    }
  });
});

it('tidies the texts, writes digits in one script, and keeps the draft as it was typed', () => {
  const draft: Given = {
    answers: { ...FAMILY.answers, head_name: '  K.   Raju ', mobile: '೦೧೨೩೪೫೬೭೮೯', q003: '೧೨' },
    persons: [person('p1', { ...FAMILY.persons[0]?.answers, birth: { birth_date: '1980-3-5' } })],
  };
  const before = JSON.stringify(draft);
  const { answers, persons } = final(ALL_TYPES, draft);
  expect(answers).toMatchObject({ head_name: 'K. Raju', mobile: '0123456789', q003: 12 });
  expect(persons.p1?.birth).toEqual({ birth_date: '1980-03-05' });
  expect(JSON.stringify(draft)).toBe(before);
});

it('keeps an answer that holds an option which was retired since', () => {
  const { answers } = final(
    ALL_TYPES,
    given({ sub_community: 'sc03', q002: ['bullock_cart', 'bicycle'] }),
  );
  expect(answers).toMatchObject({ sub_community: 'sc03', q002: ['bicycle', 'bullock_cart'] });
});

describe('the flags', () => {
  const twice = { ...FAMILY.persons[0]?.answers, relation: 'son', birth: { age: 3 } };
  const young: Given = {
    ...FAMILY,
    persons: [
      person('p1', { ...FAMILY.persons[0]?.answers, birth: { age: 17 } }),
      ...Array.from({ length: 15 }, (_, at) => person(`c${at}`, { ...twice, name: `ಮಗ ${at}` })),
      person('d1', { ...twice, name: 'ಹೆಸರು' }),
      person('d2', { ...twice, name: ' ಹೆಸರು ' }),
      person('d3', { ...twice, name: 'ಮಾದರಿ ಹೆಸರು' }),
    ],
  };

  it('are the codes of the four soft checks that were passed, each once and sorted', () => {
    const { soft } = checkAll(VERSION_1, young, TODAY, () => true);
    expect(soft).toHaveLength(5);
    expect(finalAnswers(VERSION_1, young, TODAY, soft).flags).toEqual([
      ...['family_over_15', 'head_under_18', 'mobile_on_phone', 'same_name_twice'],
    ]);
  });

  it('are none where nothing was passed', () => expect(final(VERSION_1, FAMILY).flags).toEqual([]));
});

/** The record store's own writer is the judge of what a record can hold (byte format 1, S06). */
describe('a record can hold it', () => {
  const content = (definition: FormDefinition, draft: Given): RecordContent => {
    const { soft } = checkAll(definition, draft, TODAY, () => true);
    const { answers, persons, flags } = finalAnswers(definition, draft, TODAY, soft);
    const place = '11111111-0000-5000-8000-000000000001';
    return {
      format: 1,
      record_id: '12470bb4-1860-4c7c-8aaa-e1fe63de0775',
      rev: 1,
      reference: 'K7FM-0001',
      form_version: definition.version_no,
      member_id: '643210dc-5cc3-50b6-8f40-6588494c1674',
      device_id: '965dea53-c387-5772-9592-bcc623154a1d',
      app: { build: 42, version: '0.1.0' },
      saved_at: '2027-03-08T05:46:03Z',
      consent: { at: '2027-03-08T05:40:12Z', notice_version: 1 },
      place: { district_id: place, taluk_id: place, hobli_id: place, village_id: place },
      answers,
      persons: Object.entries(persons).map(([id, own]) => ({ id, answers: own })),
      location: { reason: 'rule_off' },
      flags,
      at_home: 'yes',
    };
  };

  it('of the family of twelve, on version 1', () => {
    expect(checkAll(VERSION_1, TWELVE, TODAY).hard).toEqual([]);
    expect(recordBytes(content(VERSION_1, TWELVE)).length).toBeGreaterThan(3000);
  });

  it('of a family with an answer of every type', () => {
    const answers = {
      ...TWELVE.answers,
      q001: 'well',
      q002: ['motorcycle', 'bicycle'],
      q003: '೨',
      q005: '2001-2-3',
      q006: 'yes',
    };
    const persons = TWELVE.persons.map(({ id, answers: own }) =>
      person(id, { ...own, relation: own.relation === 'head' ? 'head' : 'son', q007: 'no' }),
    );
    const draft = { answers, persons };
    expect(checkAll(ALL_TYPES, draft, TODAY).hard).toEqual([]);
    expect(recordBytes(content(ALL_TYPES, draft)).length).toBeGreaterThan(3000);
  });
});
