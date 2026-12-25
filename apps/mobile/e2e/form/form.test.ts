/** @jest-environment node */
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { PAGES, pageOf, PLACE, stepNumber } from '@/services/collection';
import { buildView, optionsOf, presets, STEPS } from '@/services/form-engine';
import { RELATION_GENDER_V1 } from '@/services/form-engine/presets';
import { question, TODAY, VERSION_1 } from '@/services/form-engine/testing';
import type { Answers } from '@/services/record-store/types';

import {
  allDiscarded,
  askedAndKept,
  lastDiscarded,
  leftByMaestro,
  listedAndBegun,
  newerDiscarded,
  oldestResumed,
  refusedAfterAll,
  refusedAtOnce,
  withTheMarker,
} from './drafts';
import { asPattern, checksOnScreen, enrol } from './enrol';
import { familyIn, fiveIn, householdIn, MARKER, textsIn, twentyIn } from './given';
import {
  asOneRun,
  cardFlows,
  flow,
  impliedGender,
  IN_A_LIST,
  levelsOf,
  ON_THE_CARD,
  QUESTIONS,
  throughTheForm,
  type Flow,
  type Household,
} from './household';
import { around, fateOf, FIRST_AIM, steer, whichOf, type Aim } from './kills';
import { placeStep } from './place-step';
import {
  draftIn,
  filledIn,
  flagsIn,
  givenIn,
  heldIn,
  hitsIn,
  measuredIn,
  middleOf,
  standsIn,
  tallyIn,
  timingIn,
} from './said';
import { stepsOf } from './steps';

const ROOT = path.resolve(__dirname, '../../../..');
const twenty = twentyIn(ROOT);
const TEXTS = textsIn(ROOT);
const NAMES = { nameOf: (id: string) => `name of ${id}`, typedFor: (id: string) => `typed ${id}` };
const filesOf = (flows: readonly Flow[]) => flows.map(({ file }) => file.replace('.yaml', ''));
const NAMED: Readonly<Record<string, string>> = {
  card: 'name',
  relation: 'relation',
  date: 'birth',
};
/** The question that each flow answers, where it answers one. */
const codesOf = (flows: readonly Flow[]) =>
  flows.flatMap(({ file, env }) => {
    const field = env?.FIELD === 'age' ? 'birth' : /^field-(.+)/.exec(env?.FIELD ?? '')?.[1];
    return NAMED[file.replace('.yaml', '')] ?? env?.CODE ?? field ?? [];
  });

/** Nothing on a card is left open, and nothing is said that the form has chosen itself. */
function mustAnswer({ answers, people }: Household) {
  const head = { name: answers['head_name'] ?? null, relation: 'head' };
  const persons = people.map((card, at) => ({
    id: `p${at}`,
    answers: { ...(at === 0 ? head : {}), ...card } as Answers,
  }));
  const { members } = buildView(VERSION_1, { answers: {}, persons }, TODAY);
  members.forEach(({ questions }, at) => {
    const card = people[at] ?? {};
    const { gender, lives_where } = presets(card as Answers, persons, TODAY);
    const known = { ...(at === 0 ? head : {}), gender, lives_where };
    const isSaid = (code: string) => code in card && !(code === 'gender' && card[code] === gender);
    const isOpen = (code: string) => !isSaid(code) && (known[code as 'gender'] ?? null) === null;
    const codes = questions.map(({ code }) => code);
    expect(codesOf(cardFlows(card, at))).toEqual(codes.filter(isSaid));
    expect(questions.filter(({ code, mandatory }) => mandatory && isOpen(code))).toEqual([]);
  });
}

describe('a household through the screens', () => {
  const [first, second] = twenty;

  it('gives every answer of the fixture, once, in the order of the page', () => {
    const asked = VERSION_1.questions.filter((one) => pageOf(one) === 'household');
    const mandatoryFirst = [true, false].flatMap((must) =>
      asked.filter(({ mandatory }) => mandatory === must).map(({ code }) => code),
    );
    expect(QUESTIONS).toEqual(mandatoryFirst);
    for (const one of twenty) {
      const flows = throughTheForm(one, undefined, 1, NAMES);
      const given = Object.entries(one.answers).filter(([, answer]) => answer !== null);
      const consent = ['consent_count', 'consent_contact'];
      const [card = {}] = one.people;
      const ofTheFamily = codesOf(flows).filter((code) => !(code in card));
      expect(ofTheFamily).toEqual(
        QUESTIONS.filter((code) => given.some(([name]) => name === code)),
      );
      expect([...consent, ...ofTheFamily].sort()).toEqual(given.map(([code]) => code).sort());
    }
  });

  it('gives the head, on the open card, every answer that the form still asks for', () => {
    for (const one of twenty) {
      expect(one.people).toHaveLength(1);
      const { age } = one.people[0]?.['birth'] as { readonly age: number };
      const flows = throughTheForm(one, undefined, 1, NAMES);
      expect(flows).toContainEqual(flow('type', { FIELD: 'age', TEXT: `${age}` }));
      mustAnswer(one);
    }
    // A list opens over the page where there are more than seven choices. A relation has a sheet.
    const long = ON_THE_CARD.filter(
      (code) => optionsOf(VERSION_1, question(VERSION_1, code)).length > 7,
    );
    expect(long).toEqual(['relation', ...IN_A_LIST]);
  });

  it.each(['family-of-five', 'family-of-five-en', 'family-of-twelve', 'family-of-sixteen'])(
    'gives each of the %s on a card of their own what the form has not chosen',
    (name) => {
      const family = familyIn(ROOT, name);
      mustAnswer(family);
      const flows = throughTheForm(family, undefined, 1, NAMES);
      const cards = flows.filter(({ file }) => file === 'card.yaml');
      const others = family.people.slice(1);
      expect(cards).toEqual(
        others.map((card, at) => flow('card', { NUMBER: `${at + 2}`, NAME: `${card['name']}` })),
      );
    },
  );

  it('knows which gender the form hears in a relation', () => {
    const relations = optionsOf(VERSION_1, question(VERSION_1, 'relation')).map(({ code }) => code);
    expect(relations.map((one) => impliedGender(one))).toEqual(
      relations.map((one) => RELATION_GENDER_V1.get(one) ?? null),
    );
  });

  it('looks for a text as it is written, whatever Maestro makes of its marks', () => {
    for (const language of ['kn', 'en'] as const) {
      const texts = [
        TEXTS.text('home.add', language),
        TEXTS.text('check.hard.mobile_not_ten_digits', language),
        ...['work', 'education'].map((code) => TEXTS.label(code, language)),
      ];
      for (const text of texts) expect(text).toMatch(new RegExp(`^${asPattern(text)}$`));
    }
    expect(asPattern('A (b) + c?')).toBe('A .b. . c.');
    expect(() => TEXTS.text('no.such.text', 'en')).toThrow(/no.such.text/);
    expect(() => TEXTS.nameOf('no such place')).toThrow(/no such place/);
    const { place } = twenty[0];
    expect(TEXTS.nameOf(place.village_id)).toBe('Havalagiri|ಹವಳಗಿರಿ');
    expect(TEXTS.typedFor(place.hobli_id, 'en')).toBe('Sample Parijata');
  });

  it('chooses the place on a new phone, and then only what is another', () => {
    const { place } = first;
    const moved = { ...place, village_id: 'another' };
    const flowsWith = (before?: typeof place) => throughTheForm(second, before, 2, NAMES);
    expect(flowsWith()).toContainEqual(flow('place-new', levelsOf(place, NAMES)));
    expect(filesOf(flowsWith(place)).slice(0, 3)).toEqual(['agree', 'place-kept', 'go-on']);
    const [, kept, changed] = flowsWith(moved);
    expect(kept).toEqual(flow('place-kept', { NAME: 'name of another' }));
    const { village_id: VILLAGE, hobli_id: hobli } = place;
    const named = { TYPED: `typed ${VILLAGE}`, NAME: `name of ${VILLAGE}` };
    expect(changed).toEqual(
      flow('place-change', { VILLAGE, ...named, HOBLI_NAME: `name of ${hobli}` }),
    );
  });

  it('gives each flow all that it asks for', () => {
    const texts = (file: string) => readFileSync(path.join(__dirname, file), 'utf8');
    const setting = { language: 'kn', isOffline: true } as const;
    const checked = {
      one: first,
      five: fiveIn(ROOT, 22).name,
      sixteen: familyIn(ROOT, 'family-of-sixteen'),
      nextYear: 2027,
    };
    const all = [
      flow('first-form'),
      ...[0, 1].flatMap((count) => refusedAtOnce(first, count, TEXTS)),
      flow('refuse', levelsOf(first.place, TEXTS)),
      ...enrol(familyIn(ROOT, 'family-of-five'), 1, setting, TEXTS),
      ...checksOnScreen(checked, 2, setting, TEXTS),
      ...placeStep([householdIn(ROOT, 24), householdIn(ROOT, 25)], 2, setting, TEXTS),
      ...withTheMarker(first, TEXTS),
      ...refusedAfterAll(first, TEXTS),
      ...leftByMaestro(),
      ...[listedAndBegun, oldestResumed, askedAndKept, newerDiscarded].flatMap((flows) =>
        flows(first, second),
      ),
      ...allDiscarded(first, second, TEXTS),
      ...lastDiscarded(first),
      ...twenty.flatMap((one, at) => throughTheForm(one, twenty[at - 1]?.place, at + 1, NAMES)),
    ];
    for (const { file, env } of all) {
      const asked = [...texts(file).matchAll(/\$\{(\w+)\}/g)].map(([, name]) => name);
      expect(['APP_ID', ...Object.keys(env ?? {})]).toEqual(expect.arrayContaining(asked));
      expect(Object.values(env ?? {})).not.toContain('');
    }
    // Every flow of the folder is one of these, or is run by one that is.
    const used = new Set(all.map(({ file }) => file));
    for (const file of used) {
      for (const run of texts(file).match(/\S+\.yaml/g) ?? []) {
        if (!run.startsWith('..')) used.add(run);
      }
    }
    expect(readdirSync(__dirname).filter((file) => file.endsWith('.yaml'))).toEqual(
      [...used].sort(),
    );
  });

  it('knows the question about a family that has no name yet, in each language', () => {
    const [, asked] = allDiscarded(first, second, TEXTS);
    for (const language of ['kn', 'en'] as const) {
      const [title, name] = ['drafts.discard_question', 'drafts.nameless'].map((key) =>
        TEXTS.text(key, language),
      );
      const shown = `${title}`.replace('{{name}}', `${name}`.replace('{{when}}', '8 Mar 2027'));
      expect(shown).toMatch(new RegExp(`^.*${asked?.env?.NAME}.*$`));
    }
    expect(TEXTS.text('drafts.discard_question', 'en')).not.toMatch(`${asked?.env?.NAME}`);
  });

  it('becomes one file for Maestro', () => {
    const file = asOneRun('org.example.app', '/flows', [
      flow('offline'),
      flow('save', { COUNT: '3' }),
    ]);
    const [head, steps = ''] = file.split('\n---\n');
    expect(head).toBe('appId: org.example.app');
    expect(JSON.parse(steps)).toEqual([
      { runFlow: { file: '/flows/offline.yaml' } },
      { runFlow: { file: '/flows/save.yaml', env: { COUNT: '3' } } },
    ]);
  });
});

describe('what a kill left', () => {
  const held = (records: number, verified: number, drafts: string) => ({
    records,
    verified,
    drafts,
  });

  it('is a whole record, or the form as it was', () => {
    expect(fateOf(4, held(5, 5, 'none'))).toBe('saved');
    expect(fateOf(4, held(4, 4, 'review'))).toBe('kept');
  });

  it.each([
    ['a record that has not its hash', held(5, 4, 'none')],
    ['a record and its form too', held(5, 5, 'review')],
    ['neither the record nor the form', held(4, 4, 'none')],
    ['a form that lost its place', held(4, 4, 'household')],
    ['two records', held(6, 6, 'none')],
    ['a record less', held(3, 3, 'review')],
  ])('is never %s', (_what, found) => {
    expect(() => fateOf(4, found)).toThrow(/neither saved nor kept/);
  });

  it.each([-120, 40, 400, 2000])(
    'steers the next kill to the write, %i ms after the tap',
    (write) => {
      const chances = Array.from({ length: 100 }, (_one, at) => (at * 0.618) % 1);
      let aim: Aim = FIRST_AIM;
      const waits = chances.map((chance) => {
        const wait = around(aim, chance);
        aim = steer(aim, wait > write ? 'saved' : 'kept');
        return wait;
      });
      expect(waits.filter((wait) => wait > write).length).toBeGreaterThan(35);
      expect(waits.filter((wait) => wait <= write).length).toBeGreaterThan(35);
      expect(waits.filter((wait) => Math.abs(wait - write) <= 50).length).toBeGreaterThan(60);
    },
  );
});

describe('where the kills of each step fall', () => {
  const five = familyIn(ROOT, 'family-of-five');
  const elsewhere = twenty.at(-1)?.place;
  const steps = stepsOf(five, `${elsewhere?.village_id}`, TEXTS);

  it('is one question on each of the five steps, with two answers that it can have', () => {
    const pages = PAGES.filter((page) => steps.some((step) => step.page === page));
    expect(steps.map(({ page }) => page)).toEqual(pages);
    expect(pages.map(stepNumber)).toEqual(STEPS.map((_step, at) => at + 1));
    for (const { page, question: code, card, given, other } of steps) {
      if (code === PLACE) {
        // In a list of a taluk each is found by its name, whatever language the app speaks.
        expect([given, other]).toEqual([
          { choice: `choice-${five.place.village_id}`, typed: 'text Havalagiri' },
          { choice: `choice-${elsewhere?.village_id}`, typed: 'text Hale%sHalasinahalli' },
        ]);
        expect(elsewhere).toEqual({ ...five.place, village_id: elsewhere?.village_id });
        continue;
      }
      const asked = question(VERSION_1, code);
      // A line of Review leads to the page that asks.
      expect(page === 'review' ? 'household' : page).toBe(pageOf(asked));
      const isAsked = card === '-' ? five.answers : five.people[Number(card) - 1];
      const answer = `${isAsked?.[code] as string}`;
      if ('keys' in given) {
        expect([given, other]).toEqual([
          { keys: `text ${answer.slice(-1)}` },
          { keys: 'keyevent KEYCODE_DEL' },
        ]);
        continue;
      }
      expect(given).toEqual({ choice: `choice-${answer}` });
      const options = optionsOf(VERSION_1, asked).map((one) => ({ choice: `choice-${one.code}` }));
      expect(options).toEqual(expect.arrayContaining([given, other]));
      expect(other).not.toEqual(given);
    }
    // The last card, so that the form has to open in the middle of the page.
    expect(steps.map(({ card }) => card)).toEqual(['-', '-', '-', `${five.people.length}`, '-']);
  });

  it('is told with the marks of another family by nobody', () => {
    const files = readdirSync(path.join(ROOT, 'tools/synthetic'), { recursive: true });
    for (const file of files.map(String).filter((one) => one.endsWith('.json'))) {
      const text = readFileSync(path.join(ROOT, 'tools/synthetic', file), 'utf8');
      for (const word of Object.values(MARKER))
        expect({ file, is: text.includes(word) }).toEqual({ file, is: false });
    }
    expect(MARKER.mobile).toMatch(/^0\d{9}$/);
  });
});

describe('what the phone says', () => {
  const words = (line: string) => line.split(' ');

  it('tells of an unfinished form where it stands and whether it is as it was', () => {
    const line = 'stands members marital_status 5 0a1b 2c3d';
    const stands = standsIn(words(line));
    if (stands === null) throw new Error('nothing was read');
    expect(stands).toEqual({
      ...{ page: 'members', question: 'marital_status', card: '5' },
      ...{ all: '0a1b', others: '2c3d' },
    });
    expect(standsIn(words('stands members marital_status 5 0a1b'))).toBeNull();
    expect(standsIn(words('form 3 kept'))).toBeNull();
    const other = { ...stands, all: '4e5f' };
    expect(whichOf(stands, [stands, other])).toBe(0);
    expect(whichOf(other, [stands, other])).toBe(1);
    for (const change of [
      { page: 'review' },
      { question: '-' },
      { card: '4' },
      { all: '0a1c' },
      { others: '2c3e' },
    ]) {
      expect(() => whichOf({ ...stands, ...change }, [stands, other])).toThrow(
        /^the form opened at ".*", and not at "members .* 0a1b 2c3d" or "members .* 4e5f 2c3d"$/,
      );
    }
    expect(givenIn(words('given 0a1b'))).toBe('0a1b');
    expect(givenIn(words(line))).toBeNull();
  });

  it('tells what the store holds beside the records', () => {
    expect(draftIn(words('check records-draft-2 7f3a 0a1b'))).toEqual({
      ...{ number: 2, id: '7f3a', hash: '0a1b' },
    });
    expect(draftIn(words('check records-drafts review, place'))).toBeNull();
    expect(tallyIn(words('check records-declined 7f3a 2, 9c4e 1'))).toEqual(
      new Map([
        ['7f3a', 2],
        ['9c4e', 1],
      ]),
    );
    expect(tallyIn(words('check records-declined none'))).toEqual(new Map());
    expect(tallyIn(words('check records-drafts none'))).toBeNull();
    expect(hitsIn(words('check records-search-hits 0'))).toBe(0);
    expect(hitsIn(words('check records-search-columns 63'))).toBeNull();
  });

  it('is read from the lines of its log', () => {
    expect(heldIn(words('store 20 19 review'))).toEqual({
      records: 20,
      verified: 19,
      drafts: 'review',
    });
    expect(heldIn(words('store'))).toBeNull();
    expect(timingIn(words('timing save 20 63'))).toEqual({ mark: 'save', taken: 20, median: '63' });
    expect(timingIn(words('store 20 19 none'))).toBeNull();
    expect(filledIn(words('form 3 kept'), 3)).toBe('kept');
    expect(filledIn(words('form 3 kept'), 4)).toBeNull();
    const flags = 'check records-newest-flags head_under_18, same_name_twice';
    expect(flagsIn(words(flags))).toBe('head_under_18, same_name_twice');
    expect(flagsIn(words('check records-newest-form 1'))).toBeNull();
    expect(measuredIn(words('check timings-entered 10 of 10'))).toBe('10 of 10');
    expect(measuredIn(words('check records-entered 20 of 20'))).toBeNull();
  });

  it('gives the middle of a button on the screen', () => {
    const node = (id: string, bounds: string) =>
      `<node text="a &gt; b" resource-id="${id}" class="x" bounds="${bounds}" />`;
    const dump = `<hierarchy>${node('next', '[0,0][10,10]')}${node('save', '[40,2100][1040,2244]')}`;
    expect(middleOf('save', dump)).toEqual({ x: 540, y: 2172 });
    expect(middleOf('done', dump)).toBeNull();
  });

  it('gives the button of one question where two have the same', () => {
    const [node, both] = [
      (id: string, top: number) =>
        `<node text="" resource-id="${id}" class="x" bounds="[0,${top}][20,${top + 20}]" />`,
      ['field-count', 'choice-yes', 'field-contact', 'choice-yes'],
    ];
    const dump = both.map((id, at) => node(id, at * 100)).join('');
    expect(middleOf('choice-yes', dump)).toEqual({ x: 10, y: 110 });
    expect(middleOf('choice-yes', dump, 'field-contact')).toEqual({ x: 10, y: 310 });
    expect(middleOf('choice-yes', dump, 'field-other')).toBeNull();
    expect(middleOf('field-count', dump, 'field-contact')).toBeNull();
  });
});

describe('the driver, with a phone that is played', () => {
  const LOST = 'fill goes astray';
  let folder = '';
  beforeEach(() => {
    folder = mkdtempSync(path.join(tmpdir(), 'form-'));
    mkdirSync(path.join(folder, 'bin'));
    symlinkSync(path.join(__dirname, 'fake-adb.mjs'), path.join(folder, 'bin', 'adb'));
  });
  afterEach(() => rmSync(folder, { recursive: true }));

  function run(words: readonly string[], fault = '') {
    const phone = path.join(folder, 'phone');
    const summary = path.join(folder, 'summary');
    const done = spawnSync(
      path.resolve(__dirname, '../../../../tools/phone/form-flows'),
      ['org.example.app', path.join(folder, 'out'), ...words],
      {
        encoding: 'utf8',
        env: {
          ...process.env,
          PATH: `${path.join(folder, 'bin')}:${process.env['PATH']}`,
          MAESTRO: path.join(__dirname, 'fake-maestro.mjs'),
          XCRUN: path.join(__dirname, '../sync/fake-xcrun.mjs'),
          FAKE_PHONE: phone,
          FAKE_FAULT: fault,
          // The played phone counts the families as the app does, in a file of the app.
          NODE_OPTIONS: '--disable-warning=MODULE_TYPELESS_PACKAGE_JSON',
          // Only a page that never shows is waited for to the end, and a lost one for half of it.
          FORM_PATIENCE_MS: { 'nothing shows': '300', [LOST]: '2000' }[fault] ?? '30000',
          FORM_DOUBLE_TAPS: '3',
          FORM_KILLS: '14',
          // Two before the answer is written, and one after it.
          FORM_STEP_KILLS: '3',
          FORM_PAUSE_MS: '0',
          // The played phone finds its network at the second look, and hears the second key.
          FORM_CALL_LOOKS: fault === 'a call ends at once' ? '30' : '8',
          GITHUB_STEP_SUMMARY: summary,
        },
      },
    );
    const read = (file: string) => (existsSync(file) ? readFileSync(file, 'utf8') : '');
    return { ...done, told: read(`${phone}.told`).trim().split('\n'), summary: read(summary) };
  }
  const inFlight = [
    'cmd connectivity airplane-mode enable',
    'cmd connectivity airplane-mode disable',
  ];
  const switched = (told: readonly string[]) => told.filter((line) => line.includes('airplane'));
  const started = (told: readonly string[], flowName: string) =>
    told.filter((line) => line.startsWith(`maestro ${flowName}`));

  it('goes through all of them without a network, and tells what it found', () => {
    const { status, told, summary, stderr } = run([]);
    expect(stderr).toBe('');
    expect(summary).toMatch(
      /^- core-form-offline-20 \(\d+ s\): 20 of 20 saved .* 19 times .* changed 2 times/,
    );
    expect(summary).toContain(
      '| add_household | 20 | 412 |\n| step | 80 | 95 |\n| save | 20 | 63 |',
    );
    expect(summary).toMatch(
      /- enrol-five \(\d+ s\): .* in kn and in en without a network, .*; 22 held/,
    );
    expect(summary).toMatch(/- checks-on-screen \(\d+ s\): .* 3 soft checks passed with one tap/);
    expect(summary).toMatch(
      /- place-step \(\d+ s\): in kn and in en the place of the last .*hobli/,
    );
    // Counted from a new start of the app: the twenty of the first flow are not among them.
    expect(summary).toMatch(/- measure-form \(\d+ s\): .* entered a family of five 10 times/);
    expect(summary).toContain('| add_household | 10 | 412 |\n| step | 40 | 95 |\n| save | 10 |');
    expect(summary).toMatch(
      /- double-tap-save \(\d+ s\): 3 pairs .* \(the slowest 84 ms\), .* 0 slower pairs/,
    );
    expect(summary).toMatch(/- kill-during-save \(\d+ s\): 14 kills from .* no half record\n$/);
    expect(status).toBe(0);
    expect(switched(told)).toEqual(inFlight);
    expect(told.findIndex((line) => line.startsWith('am start'))).toBeGreaterThan(
      told.indexOf(`${inFlight[0]}`),
    );
    expect(told.at(-1)).toBe(inFlight[1]);
    // The app is closed, then the phone goes off, and only then are the records counted again.
    const restart = told.indexOf('reboot');
    expect(told.slice(0, restart).at(-1)).toMatch(/^cat/);
    expect(told.slice(0, restart).at(-2)).toBe('am force-stop org.example.app');
    expect(told.slice(restart)).toContain('maestro holds 20');
    // Before the first form of all the app explains the location, and at no other time.
    const flows = told.filter((line) => line.startsWith('maestro '));
    expect(flows.slice(0, 3)).toEqual([
      'maestro first-form',
      'maestro offline',
      expect.stringMatching(/^maestro agree /),
    ]);
    expect(started(told, 'first-form')).toHaveLength(1);
    expect(started(told, 'save')).toHaveLength(26);
    // Maestro is ended after half an hour, and twenty households take as long.
    const runs = [1, 2].map((one) =>
      readFileSync(path.join(folder, 'out', `core-form-offline-20-${one}.yaml`), 'utf8'),
    );
    expect(runs.map((one) => one.split('save.yaml').length - 1)).toEqual([10, 10]);
    expect(started(told, 'enrolled')).toEqual([
      expect.stringMatching(/^maestro enrolled kn .* 21$/),
      expect.stringMatching(/^maestro enrolled en .* 22$/),
    ]);
    // The small phone is the old one's.
    expect(told.filter((line) => line.startsWith('wm'))).toEqual([]);
  }, 60_000);

  it('keeps no word of a family that does not agree, and counts one more in its village', () => {
    const { status, told, summary, stderr } = run(['decline'], 'holds 34');
    expect(stderr).toBe('');
    expect(summary).toMatch(
      /^- decline \(\d+ s\): nothing stored, 34 held before and after, .* stood in 2 places of/,
    );
    expect(status).toBe(0);
    // Home counts the same households before the second family is asked.
    expect(started(told, 'holds')).toEqual(['maestro holds 34']);
    // The search looks once while the words stand there, and once after the No.
    const isStep = (line: string) => /^maestro (type|leave)|do=search/.test(line);
    const steps = told.filter(isStep).map((line) => /^maestro \w+|do=search/.exec(line)?.[0]);
    expect(steps).toEqual([
      ...['maestro type', 'maestro type', 'do=search', 'maestro leave', 'do=search'],
    ]);
    // Neither word is told to the phone by an address.
    const addresses = told.filter((line) => line.startsWith('am start')).join('\n');
    for (const word of Object.values(MARKER)) expect(addresses).not.toContain(word);
  }, 60_000);

  const heads = twenty.slice(0, 2).map(({ answers }) => `${answers['head_name']}`);
  /** What was done in the list of unfinished households, without what is the same each time. */
  const inTheList = (told: readonly string[]) =>
    told.flatMap(
      (line) => /^maestro ((listed|start|resume|headed|ask|answer|none).*)/.exec(line)?.[1] ?? [],
    );

  it('lists two unfinished households, begins one beside them and opens the chosen one', () => {
    const { status, told, summary, stderr } = run(['resume-or-new'], 'holds 34');
    expect(stderr).toBe('');
    expect(summary).toMatch(
      /^- resume-or-new \(\d+ s\): both of two .*; then each was discarded, and 34 are held as/,
    );
    expect(status).toBe(0);
    const [older, newer] = heads;
    expect(inTheList(told).slice(0, 7)).toEqual([
      ...[`listed 1 ${newer}`, `listed 2 ${older}`, 'start-new'],
      ...[`listed 2 ${newer}`, `listed 3 ${older}`, 'resume 3 household', `headed ${older}`],
    ]);
    expect(inTheList(told).at(-1)).toBe('none-left');
  }, 60_000);

  it('discards the household that the question names, and no other', () => {
    const { status, told, summary, stderr } = run(['discard']);
    expect(stderr).toBe('');
    expect(summary).toMatch(
      /^- discard \(\d+ s\): the question named .* in the store Keep left both/,
    );
    expect(status).toBe(0);
    const [older, newer] = heads;
    const wanted = [
      ...[`listed 1 ${newer}`, `ask-discard 1 ${newer}`, 'answer-discard keep'],
      ...[`listed 1 ${newer}`, `listed 2 ${older}`],
      ...[`ask-discard 1 ${newer}`, 'answer-discard discard', `listed 1 ${older}`],
      ...[`ask-discard 1 ${older}`, 'answer-discard discard', 'none-left'],
    ];
    expect(inTheList(told)).toEqual(wanted);
    // Read from the store before the two are left, and after each of the three runs.
    const asked = told.filter((line) => /:\/\/self-check\?n=/.test(line));
    expect(asked).toHaveLength(5);
  }, 60_000);

  it('kills the app at each of the five steps, and finds the form at its question', () => {
    const { status, told, summary, stderr } = run(['kill-each-step']);
    expect(stderr).toBe('');
    const fell = ['consent_contact', 'place', 'mobile', 'marital_status', 'ration_card'].map(
      (question) => `${question} 2 before and 1 after`,
    );
    expect(summary).toMatch(/^- kill-each-step \(\d+ s\): 15 of 15 kills left the form at its/);
    expect(summary).toContain(`: ${fell.join(', ')});`);
    expect(status).toBe(0);
    // After each kill the app has to open the form by itself, and the screen has to show it.
    const kills = told.flatMap((line, at) => (/^\(sleep .* & wait$/.test(line) ? [at] : []));
    expect(kills).toHaveLength(15);
    for (const at of kills) {
      expect(told[at + 1]).toMatch(/^am start .*:\/\/reopen\?n=/);
      expect(told[at + 2]).toMatch(/uiautomator/);
    }
    const filled = /fill\?household=family-of-five-0(.*?)&n=/;
    const fills = told.flatMap((line) => filled.exec(line) ?? []);
    expect(fills.filter((_one, at) => at % 2 === 1)).toEqual([
      '&until=consent&at=consent_contact&beside=yes',
      '&until=place',
      '&until=household&at=mobile',
      '&until=members&at=marital_status',
      '&until=review&at=ration_card',
      // It is Save's turn, and the app itself says that every answer stands there.
      '',
    ]);
  }, 60_000);

  it('takes a call over the form, and finds the form as it was after Android ended the app', () => {
    const { status, told, summary, stderr } = run(['call-interrupt'], 'holds 7');
    expect(stderr).toBe('');
    expect(summary).toMatch(
      /^- call-interrupt \(\d+ s\): a call rang .*, and 7 are held as before/,
    );
    expect(status).toBe(0);
    const isStep = (line: string) => /airplane|^emu|KEYCODE|^am (kill|force-stop org)/.test(line);
    const steps = told.filter(isStep);
    const call = steps.indexOf('emu gsm call 0123456789');
    // It is the call that ends the app, and nobody else, until the form is opened again.
    expect(steps.slice(call - 1, call + 7)).toEqual([
      inFlight[1],
      'emu gsm call 0123456789',
      'input keyevent KEYCODE_CALL',
      'input keyevent KEYCODE_CALL',
      'input keyevent KEYCODE_HOME',
      'am kill org.example.app',
      'emu gsm cancel 0123456789',
      inFlight[0],
    ]);
    const given = told.slice(0, told.indexOf(`${inFlight[1]}`));
    expect(given.filter((line) => /^input|reopen|uiautomator/.test(line)).slice(-3)).toEqual([
      ...[expect.stringMatching(/reopen/), expect.stringMatching(/uiautomator/)],
      expect.stringMatching(/^input tap /),
    ]);
    expect(started(told, 'answer-discard')).toEqual(['maestro answer-discard discard']);
  }, 60_000);

  it('sees that a call was taken also where the radio goes on ringing', () => {
    const { status, told, summary, stderr } = run(['call-interrupt'], 'the radio goes on ringing');
    expect(stderr).toBe('');
    expect(summary).toMatch(
      /^- call-interrupt \(\d+ s\): a call rang over the form and was answered/,
    );
    expect(status).toBe(0);
    expect(told.filter((one) => one === 'emu gsm call 0123456789')).toHaveLength(1);
  }, 60_000);

  it('is called again where a call was over before anybody saw it taken', () => {
    const { status, told, summary, stderr } = run(['call-interrupt'], 'a call ends at once');
    expect(stderr).toBe('');
    expect(summary).toMatch(
      /^- call-interrupt \(\d+ s\): a call rang over the form and was answered/,
    );
    expect(status).toBe(0);
    const line = told.filter((one) => /^emu|KEYCODE/.test(one));
    // The first key of each call comes too early, and no key while nobody calls.
    const taken = ['input keyevent KEYCODE_CALL', 'input keyevent KEYCODE_CALL'];
    expect(line).toEqual([
      ...['emu gsm call 0123456789', ...taken],
      ...['emu gsm call 0123456789', ...taken],
      ...['input keyevent KEYCODE_HOME', 'emu gsm cancel 0123456789'],
    ]);
  }, 60_000);

  it('fills the storage while an answer is given, and finds the form as it was', () => {
    const { status, told, summary, stderr } = run(['storage-full-mid-form'], 'holds 7');
    expect(stderr).toBe('');
    expect(summary).toMatch(/^- storage-full-mid-form \(\d+ s\): .*, and 7 are held as before/);
    expect(status).toBe(0);
    // All but the last 64 MB at once, and the answer is given only between the two proofs.
    const from = told.indexOf('head -c 65536 /dev/zero >full.probe');
    const script = told.slice(from, told.indexOf('rm -f /data/local/tmp/full.*'));
    expect(script).toContain(
      `fallocate -l ${1310720 * 4096 - 64 * 1024 * 1024} full.most || exit 1`,
    );
    const proof = 'isFull && echo full || echo room';
    expect(script.slice(-4)).toEqual([
      ...[proof, expect.stringMatching(/^input tap /), 'sleep 0', proof],
    ]);
    // The app has started anew, and so has the log of its database.
    const before = told.slice(0, from).filter((line) => /^am (start|force)/.test(line));
    expect(before.slice(-2)).toEqual([
      ...['am force-stop org.example.app', expect.stringMatching(/:\/\/reopen\?/)],
    ]);
    expect(started(told, 'answer-discard')).toEqual(['maestro answer-discard discard']);
  }, 60_000);

  it('enrols in Kannada on the smallest phone, and gives the display back', () => {
    const { status, told, summary } = run(['enrol-five-small']);
    expect(summary).toMatch(
      /^- enrol-five-small \(\d+ s\): .* in kn without a network, .*; 1 held/,
    );
    expect(status).toBe(0);
    const shape = ['wm size 640x1136', 'wm density 320', 'wm size reset', 'wm density reset'];
    expect(told.filter((line) => line.startsWith('wm'))).toEqual(shape);
    const [enrolled] = started(told, 'enrolled');
    const at = told.indexOf(`${enrolled}`);
    expect(at).toBeGreaterThan(told.indexOf(`${shape[1]}`));
    expect(at).toBeLessThan(told.indexOf(`${shape[2]}`));
  }, 60_000);

  it('enrols on the iPhone too, which is told of no aeroplane mode', () => {
    const iphone = ['--iphone', 'iPhone 17', '--held', '21'];
    const { status, told, summary } = run(iphone, 'holds 21');
    expect(summary).toMatch(
      /^- enrol-five \(\d+ s\): .* in kn and in en without the server, .*; 23 held/,
    );
    // There the list alone says what became of the two unfinished ones, which Maestro has left.
    expect(summary).toMatch(
      /\n- discard \(\d+ s\): the question named .* in the list Keep left both/,
    );
    expect(started(told, 'filled')).toEqual([
      'maestro filled 0 until=household&at=head_name&beside=yes household',
      'maestro filled 1 until=members&beside=yes members',
    ]);
    expect(status).toBe(0);
    // On this machine the script beside Maestro takes every phone for an Android one.
    const helper =
      /^maestro|^(pm list packages|am force-stop) dev\.mobile\.maestro$|^pm grant \S+ \S+_LOCATION$/;
    expect(told.filter((line) => !helper.test(line))).toEqual([]);
    expect(started(told, 'offline')).toEqual([]);
    expect(started(told, 'holds')).toEqual(['maestro holds 23']);
  }, 60_000);

  it('keeps the last screen of the iPhone when the flow fails there', () => {
    const iphone = ['enrol-five', '--iphone', 'iPhone 17', '--held', '3'];
    const { status, told } = run(iphone, 'nothing is preset');
    expect(status).toBe(1);
    const picture = path.join(folder, 'out', 'enrol-five.png');
    expect(told.at(-1)).toBe(`simctl io iPhone 17 screenshot ${picture}`);
    expect(existsSync(picture)).toBe(true);
  }, 60_000);

  it.each([
    [['place']],
    [['--iphone', 'iPhone 17']],
    [['--held', '3']],
    [['decline', '--iphone', 'iPhone 17', '--held', '3']],
  ])('does not know %j', (words) => {
    const { status, stderr, told } = run(words);
    expect(status).toBe(2);
    expect(stderr).toMatch(/^usage: run.ts/);
    expect(told).toEqual(['']);
  });

  it('has a job for every flow', () => {
    const jobs = readFileSync(path.join(ROOT, '.github/workflows/phone.yml'), 'utf8');
    const [, named = ''] = /part: form-drafts\n +flows: (.*)\n/.exec(jobs) ?? [];
    // Those that run where none is named, and the one of the oldest Android.
    const others = [
      ...['core-form-offline-20', 'enrol-five', 'checks-on-screen', 'place-step', 'measure-form'],
      ...['double-tap-save', 'kill-during-save', 'enrol-five-small'],
    ];
    const [, all] = /\[([\w|-]+) \.\.\.\]/.exec(run(['no-such-flow']).stderr) ?? [];
    expect(all?.split('|').sort()).toEqual([...others, ...named.split(' ')].sort());
    expect(jobs).toContain('form enrol-five-small');
  });

  it.each([
    ['core-form-offline-20', 'not counted', /FAILED: Command failed/],
    ['core-form-offline-20', 'lost at the restart', /FAILED: Command failed/],
    ['core-form-offline-20', 'a receipt is wrong', /FAILED: Command failed/],
    ['enrol-five', 'nothing is preset', /FAILED: Command failed/],
    ['enrol-five-small', 'nothing is preset', /FAILED: Command failed/],
    ['checks-on-screen', 'a flag is missing', /FAILED: the saved bytes say: head_under_18, same/],
    ['place-step', 'no hobli comes', /FAILED: Command failed/],
    ['place-step', 'half a place is saved', /FAILED: Command failed/],
    ['measure-form', 'measuring stops', /FAILED: entered: 3 of 10/],
    ['decline', 'stores a no', /FAILED: 1 held, 1 verified, drafts: none; not 0/],
    ['decline', 'the search is blind', /FAILED: the search does not find what was typed/],
    ['decline', 'the words stay', /FAILED: what was typed still stands in 2 places/],
    ['decline', 'the refused form stays', /FAILED: 0 held, 0 verified, drafts: household; not 0/],
    ['decline', 'a no is not counted', /FAILED: counted as not agreeing: nobody/],
    ['decline', 'a no is counted elsewhere', /FAILED: counted in another-village, not in 747eda1c/],
    ['resume-or-new', 'one alone is listed', /FAILED: Command failed/],
    ['resume-or-new', 'start new begins nothing', /FAILED: unfinished: draft-2 .*; not draft-2 /],
    ['resume-or-new', 'another family opens', /FAILED: Command failed/],
    ['resume-or-new', 'resume writes', /FAILED: unfinished: draft-3 .*; not draft-3 /],
    [
      'resume-or-new',
      'only the list forgets it',
      /FAILED: 0 held, .* consent,members,household; not/,
    ],
    ['discard', 'the question names nobody', /FAILED: Command failed/],
    ['discard', 'keep discards', /FAILED: Command failed/],
    ['discard', 'keep writes', /FAILED: unfinished: draft-2 .*; not draft-2 /],
    ['discard', 'the other one goes', /FAILED: Command failed/],
    ['discard', 'only the list forgets it', /FAILED: unfinished: draft-2 .*; not draft-1 [^,]*$/m],
    ['discard', 'the other one is changed', /FAILED: unfinished: draft-1 .*; not draft-1 /],
    ['discard', 'the last one stays', /FAILED: 0 held, 0 verified, drafts: household; not 0/],
    ['kill-each-step', 'nothing is written in peace', /FAILED: consent_contact took no other/],
    [
      'kill-each-step',
      'one more answer changes',
      /FAILED: the form opened at "consent [^"]*", and not at "[^"]*"$/m,
    ],
    ['kill-each-step', 'the form was not all there', /FAILED: the form opened at "consent /],
    ['kill-each-step', 'its question is out of sight', /FAILED: "field-consent_contact" was not/],
    ['kill-each-step', 'a kill takes an answer', /FAILED: the form opened at "place place - /],
    ['kill-each-step', 'a kill leads back', /FAILED: the form opened at "place - - /],
    ['kill-each-step', 'a kill takes the form', /FAILED: the form opened at "nowhere - - - -"/],
    ['kill-each-step', 'always early', /FAILED: no kill fell after consent_contact was written/],
    ['kill-each-step', 'always late', /FAILED: no kill fell before consent_contact was written/],
    ['kill-each-step', 'nothing is saved', /FAILED: "reference" was not in sight/],
    ['kill-each-step', 'half saved', /FAILED: 1 held after 0, 0 verified/],
    ['call-interrupt', 'the app ends too early', /FAILED: the app did not run when the call/],
    ['call-interrupt', 'no call comes', /FAILED: the phone rings: that did not come to be/],
    [
      'call-interrupt',
      'nobody answers',
      /FAILED: Error: the call is answered: that did not .*\nno call is known/,
    ],
    ['call-interrupt', 'Android keeps the app', /FAILED: the app is out of sight and ended: that/],
    [
      'call-interrupt',
      'a call takes the last answer',
      /FAILED: the answer before the call is gone/,
    ],
    ['call-interrupt', 'a call takes an earlier answer', /FAILED: the form opened at "members mar/],
    ['call-interrupt', 'a call leads back', /FAILED: the form opened at "members - 5 /],
    ['call-interrupt', 'a call takes the form', /FAILED: the form opened at "nowhere - - - -"/],
    [
      'storage-full-mid-form',
      'there is hardly any room',
      /FAILED: the phone has room for 16384000 /,
    ],
    ['storage-full-mid-form', 'the storage is never full', /FAILED: the storage .*: room room/],
    ['storage-full-mid-form', 'room comes free', /FAILED: the storage .*: full room/],
    [
      'storage-full-mid-form',
      'a full phone writes all the same',
      /FAILED: "retry" was not in sight/,
    ],
    ['storage-full-mid-form', 'nothing is said of it', /FAILED: "retry" was not in sight/],
    [
      'storage-full-mid-form',
      'another trouble is said',
      /FAILED: .* does not say that the phone is/,
    ],
    [
      'storage-full-mid-form',
      'a failed write leaves a mark',
      /FAILED: unfinished: draft-1 .* not /,
    ],
    [
      'storage-full-mid-form',
      'a failed write takes an answer',
      /FAILED: unfinished: draft-1 .* not /,
    ],
    ['storage-full-mid-form', 'nothing is written in peace', /FAILED: with room again the same/],
    ['storage-full-mid-form', 'the last one stays', /FAILED: 0 held, 0 verified, drafts: members;/],
    ['double-tap-save', 'two records', /FAILED: 2 held, 2 verified, drafts: none; not 1/],
    ['double-tap-save', 'reference gone', /FAILED: "reference" was not in sight/],
    ['double-tap-save', 'slow taps', /FAILED: only 0 of 9 pairs came within 100 ms/],
    ['kill-during-save', 'nothing shows', /FAILED: self-check did not show/],
    ['kill-during-save', 'half record', /FAILED: neither saved nor kept/],
    ['kill-during-save', 'answer lost', /FAILED: the form of \d+ was other, not kept/],
    ['kill-during-save', 'always early', /FAILED: no kill fell after the record/],
    ['kill-during-save', 'always late', /FAILED: no kill fell before the record/],
  ])(
    '%s fails with: %s',
    (name, fault, says) => {
      const { status, summary, told } = run([name], fault);
      expect(summary).toMatch(says);
      expect(status).toBe(1);
      expect(existsSync(path.join(folder, 'out', `${name}.png`))).toBe(true);
      expect(told.at(-1)).toBe(inFlight[1]);
    },
    60_000,
  );

  it('sends the same address again when the first went astray, and tells of it', () => {
    const { status, summary, stdout, told } = run(['kill-during-save'], LOST);
    expect(summary).toMatch(/- kill-during-save \(\d+ s\): 14 kills/);
    expect(status).toBe(0);
    const fills = told.filter((line) => line.includes('://fill?'));
    expect(fills[1]).toBe(fills[0]);
    expect(new Set(fills).size).toBe(fills.length - 1);
    const [, link] = /'(.*)'/.exec(`${fills[0]}`) ?? [];
    expect(stdout).toMatch(/\n1 of \d+ addresses were sent twice.*\n/);
    expect(stdout).toContain(`\n- ${link}\n`);
  }, 60_000);

  it('hears what was measured when the screen says it again, and tells of it', () => {
    const { status, summary, stdout } = run(['measure-form'], 'the last word is lost');
    expect(summary).toContain('| add_household | 10 | 412 |\n| step | 40 | 95 |\n| save | 10 |');
    expect(status).toBe(0);
    const late =
      '1 answers did not come at once\n- org.example.app://self-check?do=measure-form&n=';
    expect(stdout).toContain(late);
  }, 60_000);

  it('goes on after one that failed', () => {
    const { status, summary } = run(['decline', 'kill-during-save'], 'stores a no');
    expect(summary).toMatch(/- decline .*: FAILED.*\n- kill-during-save .*: 14 kills/);
    expect(status).toBe(1);
  }, 60_000);
});
