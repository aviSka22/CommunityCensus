/** @jest-environment node */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { callOf, everyStep, namesIn, stepsIn, type Call, type Step } from './flow-file';

const PROGRAMS = path.resolve(__dirname, '../../../tools/phone');
const PAGES = path.resolve(__dirname, '../app');
const filesIn = (folder: string) =>
  readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((one) => one.isFile())
    .map((one) => path.join(one.parentPath, one.name));
const FLOWS = filesIn(__dirname).filter((file) => file.endsWith('.yaml'));

interface Flow {
  readonly steps: readonly Step[];
  /** Those that stand in the file itself, also in what it gives to other flows. */
  readonly names: readonly string[];
  readonly calls: readonly Call[];
}
const flows = new Map<string, Flow>();
beforeAll(async () => {
  for (const file of FLOWS) {
    const own = await stepsIn(file);
    const steps = everyStep(own);
    const calls = steps.flatMap((step) => callOf(step, file) ?? []);
    flows.set(file, { steps: own, names: namesIn(steps), calls });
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

interface Scroll {
  readonly element?: { readonly childOf?: { readonly id?: string } };
}
const told = (step: Step | undefined, command: string) =>
  typeof step === 'object' ? step[command] : undefined;
const scrollOf = (step: Step | undefined) => told(step, 'scrollUntilVisible') as Scroll | undefined;
const isSame = (one: unknown, other: unknown) => JSON.stringify(one) === JSON.stringify(other);

/** On the iPhone alone, directly before the tap: the thing comes from behind the bars. */
function comesInReach(step: Step | undefined, element: unknown): boolean {
  const { when, file, env, commands } = (told(step, 'runFlow') ?? {}) as {
    readonly when?: { readonly platform?: string };
    readonly file?: string;
    readonly env?: { readonly ID?: string };
    readonly commands?: readonly Step[];
  };
  if (when?.platform !== 'iOS') return false;
  if (file !== undefined) {
    return path.basename(file) === 'in-reach.yaml' && env?.ID === (element as { id?: string }).id;
  }
  // What has no ID of its own is looked for in the flow itself, and moved in the same way.
  const looks = (commands ?? []).map((one) => told(one, 'runFlow') as Look | undefined);
  const [first, up, second, down] = looks.filter((one) => one !== undefined);
  const isSought = ({ when: { visible: { above, below, ...own } = {} } = {} }: Look = {}) =>
    (above ?? below) !== undefined && isSame(own, element);
  return (
    isSought(first) &&
    path.basename(up?.file ?? '') === 'page-up.yaml' &&
    isSought(second) &&
    path.basename(down?.file ?? '') === 'page-down.yaml'
  );
}
interface Look {
  readonly file?: string;
  readonly when?: { readonly visible?: Readonly<Record<string, unknown>> };
}

/** For an iPhone a thing behind a bar is in sight: `parts/in-reach.yaml` says more. */
it('tap nothing that they have scrolled to before it is clear of the bars', () => {
  const bare = [...flows].flatMap(([file, { steps }]) =>
    steps.flatMap((step, at) => {
      const element = told(step, 'tapOn');
      const isScrolledTo = steps
        .slice(0, at)
        .some((one) => isSame(scrollOf(one)?.element ?? null, element ?? undefined));
      if (!isScrolledTo || comesInReach(steps[at - 1], element)) return [];
      // This list goes down to the edge of the screen, and nothing lies over it.
      if ((element as Scroll['element'])?.childOf?.id === 'picker-list') return [];
      return [`${path.relative(__dirname, file)}: ${JSON.stringify(element)}`];
    }),
  );
  expect(bare).toEqual([]);
});

/** The first flows of a job that need the server: this one, and those of `tools/phone/entry-flows`. */
it('wait for the server before a new member asks for a code', () => {
  const { calls = [] } = flows.get(path.join(__dirname, 'parts/new-member.yaml')) ?? {};
  expect(calls.map(({ file }) => path.basename(file, '.yaml'))).toEqual([
    ...['server-answers', 'fresh', 'ask-for-code'],
  ]);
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
