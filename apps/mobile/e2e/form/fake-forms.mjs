/** The unfinished forms of the played phone: what is given in them, and what stands on their pages. */
import { readFileSync } from 'node:fs';

import { familyNumber } from '../../src/dev/fill/families.ts';

import { fault, phone } from './fake-phone.mjs';

const read = (file) => JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8'));

/** Where the family of five lives, and another village of the same taluk. */
const HAVALAGIRI = '747eda1c-2563-46a4-b59a-1c75f6b24cc6';
const HALE_HALASINAHALLI = 'b10b22d5-078f-4e1a-9220-5efa28eabdd7';

/**
 * What stands on the page of each question, from the top, one layer over the other, and what a tap
 * there does: it leads `on` to the next layer, gives the family's own answer or the `other` one, or
 * spoils something else. The two questions of the notice have the same answers.
 */
const PAGES = {
  consent_contact: [
    [
      ...[['field-consent_count'], ['choice-yes', 'spoil'], ['choice-no', 'spoil']],
      ...[['field-consent_contact'], ['choice-yes', 'given'], ['choice-no', 'other']],
    ],
  ],
  // The list of a whole taluk has neither village in sight, before one is found by its name.
  place: [
    [['place-village', 'on']],
    [['picker-search', 'on'], ['picker-list']],
    [['picker-search'], ['picker-list']],
    [['picker-search'], ['picker-list'], [`choice-${HAVALAGIRI}`, 'given']],
    [['picker-search'], ['picker-list'], [`choice-${HALE_HALASINAHALLI}`, 'other']],
  ],
  mobile: [[['field-mobile', 'on']], [['field-mobile']]],
  marital_status: [
    [['field-marital_status'], ['choice-married', 'other'], ['choice-widowed', 'given']],
  ],
  ration_card: [
    [
      ['save', 'save'],
      ['review-ration_card', 'on'],
    ],
    [['field-ration_card'], ['choice-bpl', 'given'], ['choice-apl', 'other']],
  ],
  '-': [[['save', 'save']]],
};
/**
 * Keys do something only `at` the layer whose field was tapped. The tenth digit is an answer where
 * the other one stands, and to take it away is one where it stands itself. The name of a village
 * leads to the layer that has it.
 */
const KEYS = {
  mobile: { at: 1, 'text 4': ['other', 'given'], 'keyevent KEYCODE_DEL': ['given', 'other'] },
  place: { at: 2, 'text Havalagiri': 3, 'text Hale%sHalasinahalli': 4 },
};

const inWords = ({ answers, rest }, without) => {
  const given = Object.entries(answers).filter(([code]) => code !== without);
  return `${given.map((one) => one.join(':')).join('.')}.${rest}`;
};
/** The words of the page `reopen`, and the last ones of a draft on the self-check screen. */
export const standing = ({ page, question, card, ...draft }) =>
  [page, question, card, inWords(draft), inWords(draft, question)].join(' ');
export const inShort = (draft) => `${inWords(draft)}.${draft.written}`;

/** The answers of a family that the page `fill` knows: one of the twenty, or `family-of-five`. */
function answersOf(household) {
  const [, name, another = 0] = /^(family-.*?)(?:-(\d+))?$/.exec(household) ?? [];
  const these = read(`../../../../tools/synthetic/${name ?? 'phase1-households-20'}.json`);
  return familyNumber(Number(name === undefined ? household : another), [these].flat()).answers;
}

/** Where the page `fill` does not begin it, a flow types the name and the number itself. */
export function begin(household) {
  const id = `draft-${(phone.begun += 1)}`;
  const at = { page: 'place', question: '-', card: '-' };
  const { head_name: name = null, mobile = null } =
    household === undefined ? {} : answersOf(household);
  const given = { family: [name, mobile], answers: {}, rest: 0, written: 0 };
  phone.drafts.unshift({ id, household, ...at, ...given });
  return phone.drafts[0];
}

/** A household with this name or this number is on the phone. The app asks about it (S15). */
export const isKnown = ({ family }) =>
  phone.families.some((one) => one.some((word, at) => word !== null && word === family[at]));

/** What the page `fill` does, as it is told in its address. Gives how it found the form. */
export function fill({ household, until = 'review', at, beside }) {
  const isNew = beside === 'yes' || phone.drafts.length === 0;
  const draft = isNew ? begin(household) : phone.drafts[0];
  phone.screen = 'form';
  if (!isNew && fault === 'answer lost') draft.rest += 1;
  const isOther = Object.values(draft.answers).includes('other') || draft.rest > 0;
  if (draft.household !== household || isOther) return [draft, 'other'];
  if (!isNew && draft.page === 'review') return [draft, 'kept'];
  if (isKnown(draft) && !['consent', 'place', 'household'].includes(until)) {
    phone.screen = 'possible-duplicate';
    return [draft, 'known'];
  }
  draft.page = until;
  draft.question = at ?? (until === 'place' ? 'place' : '-');
  draft.card = at === 'marital_status' ? '5' : '-';
  if (draft.question !== '-') draft.answers[draft.question] = 'given';
  return [draft, 'filled'];
}

/** Save has written the record of the form that stood at Review. */
export function save() {
  if (fault === 'nothing is saved') return;
  if (fault === 'half saved') phone.half = 1;
  phone.records += 1;
  phone.families.push(phone.drafts.shift().family);
  phone.screen = 'saved';
}

/** The list of them, the newest first: what the member sees of what the store has. */
export const inTheList = () => phone.drafts.filter(({ isForgotten }) => !isForgotten);
/** What the list and its question call the family. */
export const nameOf = ({ family: [name] }) =>
  name ?? read('../../src/i18n/en.json')['drafts.nameless'];
/** The question about one of the list is answered. */
export function answerDiscard(draft, which) {
  const [other] = phone.drafts.filter((one) => one !== draft);
  if (fault === 'keep writes' && which === 'keep') draft.written += 1;
  if (which === 'keep' && fault !== 'keep discards') return;
  const stays = other === undefined ? 'the last one stays' : 'only the list forgets it';
  if (fault === stays) draft.isForgotten = true;
  else phone.drafts.splice(phone.drafts.indexOf(draft), 1);
  if (fault === 'the other one goes') phone.drafts.splice(0, 1, draft);
  if (fault === 'the other one is changed' && other !== undefined) other.written += 1;
}

/** The family of the newest form does not agree. */
export function refuse(village) {
  phone.drafts.shift();
  phone.declined[village] = (phone.declined[village] ?? 0) + 1;
  phone.marked = 0;
}

/** From the top to the bottom, each thing in a row of its own. */
export function inSight() {
  if (phone.screen === 'saved') return [['reference']];
  if (phone.screen !== 'form' || phone.drafts.length === 0) return [];
  if (phone.trouble !== null) {
    const words = read('../../src/i18n/kn.json');
    const said = [phone.trouble, 'space.full_earlier'].map((key) => ['', undefined, words[key]]);
    return [['state-error'], ...said, ['retry']];
  }
  return PAGES[phone.drafts[0].question][phone.layer];
}
const FIRST_ROW = 240;
const ROW = 80;
export const middleOfRow = (row) => FIRST_ROW + row * ROW;

function answer(which) {
  const [draft] = phone.drafts;
  phone.layer = 0;
  if (which === 'spoil') draft.rest += 1;
  else draft.answers[draft.question] = which;
  if (fault === 'one more answer changes') draft.rest = which === 'other' ? 1 : 0;
  draft.written += 1;
}

function type(words) {
  const [draft] = phone.drafts;
  const { at, [words]: does } = KEYS[draft?.question] ?? {};
  if (phone.layer !== at || does === undefined) return;
  if (Number.isInteger(does)) phone.layer = does;
  else answer(draft.answers[draft.question] === does[0] ? does[1] : 'spoil');
}

/** One command of `input`. */
export function perform(words) {
  const [, y] = /^tap \d+ (\d+)$/.exec(words) ?? [];
  if (y === undefined) {
    type(words);
    return;
  }
  const [, does] = inSight()[(Number(y) - FIRST_ROW) / ROW] ?? [];
  if (does === 'on') phone.layer += 1;
  else if (does === 'save') save();
  else if (does !== undefined) answer(does);
}
