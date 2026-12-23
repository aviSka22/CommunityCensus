/** @jest-environment node */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { callOf, everyStep, namesIn, stepsIn, type Call } from './flow-file';

const PROGRAMS = path.resolve(__dirname, '../../../tools/phone');
const PAGES = path.resolve(__dirname, '../app');
const filesIn = (folder: string) =>
  readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((one) => one.isFile())
    .map((one) => path.join(one.parentPath, one.name));
const FLOWS = filesIn(__dirname).filter((file) => file.endsWith('.yaml'));

interface Flow {
  /** Those that stand in the file itself, also in what it gives to other flows. */
  readonly names: readonly string[];
  readonly calls: readonly Call[];
}
const flows = new Map<string, Flow>();
beforeAll(async () => {
  for (const file of FLOWS) {
    const steps = everyStep(await stepsIn(file));
    const calls = steps.flatMap((step) => callOf(step, file) ?? []);
    flows.set(file, { names: namesIn(steps), calls });
  }
});
const allCalls = () => [...flows.values()].flatMap(({ calls }) => calls);

/** What a flow asks for from outside, by itself or through the flows that it runs. */
function asks(file: string): string[] {
  const { names, calls } = flows.get(file) ?? { names: [], calls: [] };
  const below = calls.flatMap((call) => asks(call.file).filter((name) => !(name in call.env)));
  return [...new Set([...names, ...below])].filter((name) => name !== 'APP_ID').sort();
}

it('run only flows that are there', () => {
  const called = allCalls().map(({ file }) => file);
  expect(called.length).toBeGreaterThan(40);
  expect(called.filter((file) => !flows.has(file))).toEqual([]);
});

/** Maestro takes a name that nobody gives for the word `undefined`, and looks for that. */
it('are given all that they ask for by whoever starts them', () => {
  const called = new Set(allCalls().map(({ file }) => file));
  const isProgram = (file: string) => !/\.(?:test\.tsx?|py|yaml|mjs)$/.test(file);
  const programs = [...filesIn(PROGRAMS), ...filesIn(__dirname)]
    .filter(isProgram)
    .map((file) => ({ file, text: readFileSync(file, 'utf8') }));
  for (const flow of FLOWS.filter((one) => !called.has(one))) {
    const folder = path.basename(path.dirname(flow));
    const theirs = programs.filter(
      ({ file, text }) => path.dirname(file) === path.dirname(flow) || text.includes(`${folder}/`),
    );
    const isGiven = (name: string) =>
      theirs.some(({ text }) => new RegExp(`\\b${name}\\b`).test(text));
    expect({ flow, given: asks(flow).filter(isGiven) }).toEqual({ flow, given: asks(flow) });
  }
});

/** A link to a page that is not there opens another one, and the flow waits for nothing. */
it('open only pages of the app', () => {
  const pages = new Set(
    filesIn(PAGES).map((file) =>
      path
        .relative(PAGES, file)
        .replace(/\([\w-]+\)\//g, '')
        .replace(/(?:\/?index)?\.tsx$/, ''),
    ),
  );
  const opened = allCalls()
    .filter(({ file }) => path.basename(file) === 'open.yaml')
    .map(({ env }) => String(env['PAGE']).split('?')[0] ?? '')
    // Which one it is, the flow is told from outside.
    .filter((page) => !page.startsWith('$'))
    .map((page) => page.replace(/^\//, ''));
  expect(opened).toEqual(expect.arrayContaining(['', 'gallery', 'self-check']));
  expect(opened.filter((page) => !pages.has(page))).toEqual([]);
});
