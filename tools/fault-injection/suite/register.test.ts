/** What the register says of a family is what its member was told (S12). */
import assert from 'node:assert/strict';
import test from 'node:test';

import { VERSION_1 } from '@/services/form-engine/testing';
import type { Answer, Answers } from '@/services/record-store/types';

import { TestPhone } from '../runner/phone';
import { register, type RegisterRow } from '../runner/register';

/** Where the data dictionary keeps an answer that has not the column of its own name. */
const COLUMNS: Readonly<Record<string, string>> = {
  ration_card: 'ration_card_type',
  house_ownership: 'house_tenure',
  land: 'land_band',
  respondent: 'respondent_person_id',
  own_mobile: 'mobile',
};
/** Without a yes to it there is no household, so it has no column. */
const NO_COLUMN = 'consent_count';

/** The register keeps a yes and a no as true and false. */
const asTruth = (answer: Answer): boolean | null => (answer === null ? null : answer === 'yes');

function columnsOf(code: string, answer: Answer): RegisterRow {
  if (code === 'birth') {
    const { age = null, birth_date = null } = (answer ?? {}) as Record<string, string | number>;
    return { age_stated: age, birth_date };
  }
  return {
    [COLUMNS[code] ?? code]: code === 'consent_contact' ? asTruth(answer) : answer,
  };
}

/** Each question of the form has its answer in its column, or an empty column where it has none. */
function mustStand(scope: 'household' | 'member', answers: Answers, row: RegisterRow) {
  for (const question of VERSION_1.questions) {
    if (question.scope !== scope || question.code === NO_COLUMN) continue;
    const wanted = columnsOf(question.code, answers[question.code] ?? null);
    const found = Object.fromEntries(Object.keys(wanted).map((name) => [name, row[name]]));
    assert.deepEqual(found, wanted);
  }
  assert.deepEqual(row['added_answers'], {});
}
const answered = (answers: Answers) =>
  Object.entries(answers).flatMap(([code, answer]) => (answer === null ? [] : [code]));

test('register', async () => {
  const phone = await TestPhone.with([]);
  const said = await phone.enrol('family-of-five');
  await phone.sendsTheRest({ received: 1 });
  const { household, persons } = await register.household(said.record_id);

  // The family answers all of Part 7, so an answer that goes nowhere cannot hide.
  const all = [said, ...said.persons].flatMap(({ answers }) => answered(answers));
  assert.deepEqual(new Set(all), new Set(VERSION_1.questions.map(({ code }) => code)));

  mustStand('household', said.answers, household);
  assert.equal(persons.length, 5);
  for (const [at, { id, answers }] of said.persons.entries()) {
    const row = persons[at] ?? {};
    assert.deepEqual([row['id'], row['position']], [id, at + 1]);
    mustStand('member', answers, row);
  }
  assert.ok(persons.some(({ id }) => id === household['respondent_person_id']));
  const { flags, form_version, reference, place } = said;
  const wanted = {
    flags,
    form_version,
    reference,
    at_home: asTruth(said.at_home),
    ...place,
  };
  const found = Object.fromEntries(Object.keys(wanted).map((name) => [name, household[name]]));
  assert.deepEqual(found, wanted);
});
