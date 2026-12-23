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

import { pageOf } from '@/services/collection';
import { buildView, optionsOf, presets } from '@/services/form-engine';
import { question, TODAY, VERSION_1 } from '@/services/form-engine/testing';

import households from '../../../../tools/synthetic/phase1-households-20.json';

import {
  asOneRun,
  flow,
  IN_A_LIST,
  ON_THE_CARD,
  QUESTIONS,
  throughTheForm,
  type Flow,
  type Household,
} from './household';
import { around, fateOf, FIRST_AIM, steer, type Aim } from './kills';
import { filledIn, heldIn, middleOf, timingIn } from './said';

const twenty = households as unknown as readonly Household[];
const nameOf = (id: string) => `name of ${id}`;
const filesOf = (flows: readonly Flow[]) => flows.map(({ file }) => file.replace('.yaml', ''));
/** The question that each flow answers, where it answers one by its name. */
const codesOf = (flows: readonly Flow[]) =>
  flows.flatMap(({ env }) => env?.CODE ?? /^field-(.+)/.exec(env?.FIELD ?? '')?.[1] ?? []);

describe('a household through the screens', () => {
  const [first, second] = twenty;
  if (first === undefined || second === undefined) throw new Error('no fixture');

  it('gives every answer of the fixture, once, in the order of the page', () => {
    const asked = VERSION_1.questions.filter((one) => pageOf(one) === 'household');
    const mandatoryFirst = [true, false].flatMap((must) =>
      asked.filter(({ mandatory }) => mandatory === must).map(({ code }) => code),
    );
    expect(QUESTIONS).toEqual(mandatoryFirst);
    for (const one of twenty) {
      const flows = throughTheForm(one, undefined, 1, nameOf);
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
      const [card = {}] = one.people;
      expect(one.people).toHaveLength(1);
      const head = { id: 'p1', answers: { name: 'known', relation: 'head', ...card } };
      const chosen = presets(head.answers, [head], TODAY);
      expect(chosen).toEqual({ lives_where: 'here', respondent: 'p1' });
      const { members } = buildView(VERSION_1, { answers: {}, persons: [head] }, TODAY);
      const open = (members[0]?.questions ?? [])
        .filter(({ code, mandatory }) => mandatory && !['name', 'relation'].includes(code))
        .map(({ code }) => code)
        .filter((code) => !(code in chosen));
      expect(ON_THE_CARD.filter((code) => code in card)).toEqual(open);
      const flows = throughTheForm(one, undefined, 1, nameOf);
      const { age } = card['birth'] as { readonly age: number };
      expect(flows).toContainEqual(flow('type', { FIELD: 'age', TEXT: String(age) }));
      expect(codesOf(flows)).toEqual(
        expect.arrayContaining(open.filter((code) => code !== 'birth')),
      );
    }
    // A list opens over the page where there are more than seven choices.
    const long = ON_THE_CARD.filter(
      (code) => optionsOf(VERSION_1, question(VERSION_1, code)).length > 7,
    );
    expect([...IN_A_LIST]).toEqual(long);
  });

  it('chooses the place on a new phone, and then only what is another', () => {
    const { place } = first;
    const moved = { ...place, village_id: 'another' };
    const flowsWith = (before?: typeof place) => throughTheForm(second, before, 2, nameOf);
    expect(filesOf(flowsWith())).toContain('place-new');
    expect(filesOf(flowsWith(place)).slice(0, 3)).toEqual(['agree', 'place-kept', 'go-on']);
    const [, kept, changed] = flowsWith(moved);
    expect(kept).toEqual(flow('place-kept', { NAME: 'name of another' }));
    expect(changed).toEqual(
      flow('place-change', { VILLAGE: place.village_id, NAME: nameOf(place.village_id) }),
    );
  });

  it('gives each flow all that it asks for', () => {
    const texts = (file: string) => readFileSync(path.join(__dirname, file), 'utf8');
    const all = [
      flow('offline'),
      flow('decline', { COUNT: '1' }),
      flow('holds', { COUNT: '1' }),
      ...twenty.flatMap((one, at) => throughTheForm(one, twenty[at - 1]?.place, at + 1, nameOf)),
    ];
    for (const { file, env } of all) {
      const asked = [...texts(file).matchAll(/\$\{(\w+)\}/g)].map(([, name]) => name);
      expect(['APP_ID', ...Object.keys(env ?? {})]).toEqual(expect.arrayContaining(asked));
      expect(Object.values(env ?? {})).not.toContain('');
    }
    // Every flow of the folder is used by one of these, or by the driver through one of them.
    const used = new Set(
      all.flatMap(({ file }) => [file, ...(texts(file).match(/\S+\.yaml/g) ?? [])]),
    );
    expect(readdirSync(__dirname).filter((file) => file.endsWith('.yaml'))).toEqual(
      [...used].filter((file) => !file.startsWith('..')).sort(),
    );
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

describe('what the phone says', () => {
  const words = (line: string) => line.split(' ');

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
  });

  it('gives the middle of a button on the screen', () => {
    const node = (id: string, bounds: string) =>
      `<node text="a &gt; b" resource-id="${id}" class="x" bounds="${bounds}" />`;
    const dump = `<hierarchy>${node('next', '[0,0][10,10]')}${node('save', '[40,2100][1040,2244]')}`;
    expect(middleOf('save', dump)).toEqual({ x: 540, y: 2172 });
    expect(middleOf('done', dump)).toBeNull();
  });
});

describe('the driver, with a phone that is played', () => {
  let folder = '';
  beforeEach(() => {
    folder = mkdtempSync(path.join(tmpdir(), 'form-'));
    mkdirSync(path.join(folder, 'bin'));
    symlinkSync(path.join(__dirname, 'fake-adb.mjs'), path.join(folder, 'bin', 'adb'));
  });
  afterEach(() => rmSync(folder, { recursive: true }));

  function run(flows: readonly string[], fault = '') {
    const phone = path.join(folder, 'phone');
    const summary = path.join(folder, 'summary');
    const done = spawnSync(
      path.resolve(__dirname, '../../../../tools/phone/form-flows'),
      ['org.example.app', path.join(folder, 'out'), ...flows],
      {
        encoding: 'utf8',
        env: {
          ...process.env,
          PATH: `${path.join(folder, 'bin')}:${process.env['PATH']}`,
          MAESTRO: path.join(__dirname, 'fake-maestro.mjs'),
          FAKE_PHONE: phone,
          FAKE_FAULT: fault,
          // Only a page that never shows is waited for to the end.
          FORM_PATIENCE_MS: fault === 'nothing shows' ? '300' : '30000',
          FORM_DOUBLE_TAPS: '3',
          FORM_KILLS: '14',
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

  it('goes through all of them without a network, and tells what it found', () => {
    const { status, told, summary, stderr } = run([]);
    expect(stderr).toBe('');
    expect(summary).toMatch(
      /^- core-form-offline-20: 20 of 20 saved .* 19 times .* changed 2 times/,
    );
    expect(summary).toContain(
      '| add_household | 20 | 412 |\n| step | 80 | 95 |\n| save | 20 | 63 |',
    );
    expect(summary).toContain('- decline: nothing stored, 20 held before and after');
    expect(summary).toMatch(
      /- double-tap-save: 3 pairs .* \(the slowest 84 ms\), .* 0 slower pairs/,
    );
    expect(summary).toMatch(/- kill-during-save: 14 kills from .* no half record\n$/);
    expect(status).toBe(0);
    expect([told[0], told.at(-1)]).toEqual(inFlight);
    // The app is closed, then the phone goes off, and only then are the records counted again.
    const restart = told.indexOf('reboot');
    expect(told.slice(0, restart).at(-1)).toMatch(/^cat/);
    expect(told.slice(0, restart).at(-2)).toBe('am force-stop org.example.app');
    expect(told.slice(restart)).toContain('maestro holds 20');
    expect(told.filter((line) => line.startsWith('maestro save'))).toHaveLength(20);
  }, 60_000);

  it.each([
    ['core-form-offline-20', 'not counted', /FAILED: Command failed/],
    ['core-form-offline-20', 'lost at the restart', /FAILED: Command failed/],
    ['decline', 'stores a no', /FAILED: 1 held, 1 verified, drafts: none; not 0/],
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

  it('goes on after one that failed, and knows only its own flows', () => {
    const { status, summary } = run(['decline', 'kill-during-save'], 'stores a no');
    expect(summary).toMatch(/- decline: FAILED.*\n- kill-during-save: 14 kills/);
    expect(status).toBe(1);
    expect(run(['place']).status).toBe(2);
  }, 60_000);
});
