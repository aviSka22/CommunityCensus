#!/usr/bin/env node
/** Stands in for `maestro`, with the phone of `fake-phone.mjs` in front of it. */
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { answerDiscard, begin, inTheList, isKnown, nameOf, refuse, save } from './fake-forms.mjs';
import { closed, fault, keep, phone, told } from './fake-phone.mjs';

/** What the flow `decline` types, and the self-check screen looks for. */
const MARKER = ['Quercus Marker', '0707070707'];

phone.address = null;
phone.helper = true;
const steps = JSON.parse(readFileSync(process.argv.at(-1), 'utf8').split('\n---\n')[1]);

/** One of the list, by its number, which was opened or asked about last. */
let chosen;
const take = (number) => (chosen = inTheList()[Number(number) - 1]);
/** Maestro takes the name for a pattern, and here for a part of the words where `around` says so. */
const isNamed = (draft, NAME, around = '') =>
  draft !== undefined && new RegExp(`^${around}(?:${NAME})${around}$`).test(nameOf(draft));

/** Whether the flow finds what it looks for. */
const FLOWS = {
  offline: () => phone.offline,
  agree() {
    phone.added += 1;
    return begin();
  },
  type({ FIELD, TEXT }) {
    if (MARKER.includes(TEXT)) phone.marked += 1;
    const at = ['field-head_name', 'field-mobile'].indexOf(FIELD);
    if (at !== -1) phone.drafts[0].family[at] = TEXT;
    return true;
  },
  // A page that asks about the family stands in the way (S15), here and at Save.
  'go-on'({ PAGE }) {
    const [draft] = phone.drafts;
    if (draft === undefined) return true;
    if (PAGE === 'members' && isKnown(draft)) return false;
    draft.page = PAGE;
    return true;
  },
  save: ({ COUNT }) => {
    if (isKnown(phone.drafts[0])) return false;
    save();
    phone.flags = phone.next ?? 'none';
    return `${phone.records}` === COUNT && !(fault === 'not counted' && phone.records === 7);
  },
  measured: () => phone.added > 0 && fault !== 'a receipt is wrong',
  decline({ VILLAGE }) {
    begin();
    refuse(VILLAGE);
    if (fault === 'stores a no') phone.records += 1;
    return true;
  },
  drafts() {
    closed();
    return inTheList().length > 0;
  },
  listed: ({ NUMBER, NAME }) =>
    isNamed(take(NUMBER), NAME) && !(fault === 'one alone is listed' && NUMBER === '2'),
  'start-new'() {
    if (fault === 'start new begins nothing') phone.drafts[0].written += 1;
    else begin().page = 'consent';
    return true;
  },
  resume({ NUMBER, PAGE }) {
    const isThere = take(NUMBER)?.page === PAGE;
    if (fault === 'resume writes') chosen.written += 1;
    if (fault === 'another family opens') take(Number(NUMBER) - 1);
    return isThere;
  },
  headed: ({ NAME }) => isNamed(chosen, NAME),
  'ask-discard': ({ NUMBER, NAME }) =>
    isNamed(take(NUMBER), NAME, '.*') && fault !== 'the question names nobody',
  'answer-discard'({ ANSWER }) {
    answerDiscard(chosen, ANSWER);
    return true;
  },
  'none-left': () => inTheList().length === 0,
  leave({ VILLAGE }) {
    const { marked } = phone;
    const [draft] = phone.drafts;
    refuse(fault === 'a no is counted elsewhere' ? 'another-village' : VILLAGE);
    if (fault === 'a no is not counted') phone.declined[VILLAGE] -= 1;
    if (fault === 'the words stay') phone.marked = marked;
    if (fault === 'the refused form stays') phone.drafts.unshift(draft);
    return true;
  },
  preset: () => fault !== 'nothing is preset',
  'place-stands': () => fault !== 'no hobli comes',
  stopped: ({ FIELD, BUTTON }) =>
    fault !== 'half a place is saved' || FIELD !== 'place-taluk' || BUTTON !== 'save',
  enrolled: ({ COUNT }) => {
    if (isKnown(phone.drafts[0])) return false;
    save();
    return `${phone.records}` === COUNT;
  },
  filled: ({ FAMILY, AT }) => {
    const all = ['family_over_15', 'head_under_18', 'same_name_twice'];
    const passed = fault === 'a flag is missing' ? all.slice(1) : all;
    phone.next = FAMILY === 'family-of-sixteen' ? passed.join(', ') : 'none';
    begin(FAMILY).page = AT;
    return true;
  },
  holds: ({ COUNT }) =>
    `${phone.records}` === COUNT && phone.half === 0 && phone.drafts.length === 0,
  // One that was stored on a No is left to the driver.
  'holds-none': () => phone.records === 0 || fault === 'stores a no',
};

for (const { runFlow } of steps) {
  const name = path.basename(runFlow.file, '.yaml');
  told(`maestro ${name} ${Object.values(runFlow.env ?? {}).join(' ')}`.trim());
  if (!(FLOWS[name]?.(runFlow.env) ?? true)) {
    process.stdout.write(`${name} failed\n`);
    process.exitCode = 1;
    break;
  }
}
keep();
