/** @jest-environment node */
/**
 * An iPhone tells the whole frame of a thing also where a bar lies over it. Wherever something
 * stands on a page, however long the page is and however far it has been moved, the flows that
 * scroll to it and tap it must not press the bar in its place.
 */
import path from 'node:path';

import { carried, middleOf, SCREEN, scrollBarsOf, swipeOf } from './iphone-layout';
import { partInSight, playerOn, type Played, type Thing } from './player';

/** As the first run on GitHub's Mac had them. */
const [UNDER_THE_TOP_BAR, OVER_NEXT] = [159, 764];
const ROW = 56;
const WORDS = 36;

interface Page {
  /** From the beginning of the page to the first question, and from the last one to its end. */
  readonly before: number;
  readonly after: number;
  readonly movedBy?: number;
  /** What the IDs of its rows begin with. */
  readonly row?: string;
  readonly rows?: readonly string[];
  /** One under the other, with the same answers. */
  readonly questions?: readonly string[];
  /** So long the page runs on after a swipe. The Macs have shown it only within some bounds. */
  readonly runsOn?: number | undefined;
  /** Where the page ends: above the bar with Next, or with the screen. */
  readonly end?: number;
  /** So many taps come to nothing, although no bar lies over the choice. */
  readonly lost?: number;
}
const CHOICES = ['a', 'b', 'c'];

interface Placed extends Thing {
  readonly question: string;
}

/** The questions of a page of an iPhone, and what the taps have hit. */
function iphoneWith(page: Page) {
  const { before, after, movedBy = 0, row = 'choice', rows = CHOICES, runsOn, lost = 0 } = page;
  const { questions = ['one'], end = OVER_NEXT } = page;
  const height = WORDS + rows.length * ROW;
  const room = end - UNDER_THE_TOP_BAR;
  const most = Math.max(0, before + questions.length * height + after - room);
  let moved = Math.min(movedBy, most);
  const hit: string[] = [];
  const chosen = new Map<string, string>();
  const thing = (id: string, depth: number, top: number, tall: number, question = ''): Placed => {
    const isChosen = chosen.get(question) === id;
    const state = `radio button, ${isChosen ? 'checked' : 'unchecked'}`;
    const words = [state, `${id} by name`];
    const frame = { top, height: tall };
    return { id, words, selected: isChosen, enabled: true, depth, frame, question };
  };
  const bars = scrollBarsOf({ from: UNDER_THE_TOP_BAR, to: end }).map((bar) => {
    return { ...thing('', 0, 0, 0), ...bar };
  });
  const look = () => {
    const top = UNDER_THE_TOP_BAR - moved + before;
    return [
      // Where a line of Review leads.
      ...(hit.length === 0 ? [] : [thing('step-next', 0, 0, SCREEN)]),
      thing('back', 1, 62, 48),
      ...questions.flatMap((code, number) => {
        const from = top + number * height;
        return [
          thing(`field-${code}`, 1, from, height),
          ...rows.map((id, at) =>
            thing(`${row}-${id}`, 2, from + WORDS + at * ROW, ROW, `field-${code}`),
          ),
        ];
      }),
      ...(end === OVER_NEXT ? [thing('next', 1, 777, 50)] : []),
      ...bars,
    ].filter(({ frame }) => frame !== undefined && partInSight(frame, SCREEN) >= 0.1);
  };
  const moveBy = (points: number) => {
    moved = Math.min(Math.max(moved + points, 0), most);
    return Promise.resolve();
  };
  const never = () => Promise.reject(new Error('is not done here'));
  const phone: Played<Placed> = {
    platform: 'iOS',
    height: SCREEN,
    patience: 40,
    look: () => Promise.resolve(look()),
    tap({ id, question, frame }) {
      const middle = frame === undefined ? 0 : middleOf(frame);
      const isCovered = middle < UNDER_THE_TOP_BAR || middle >= end;
      hit.push(isCovered ? `a bar, instead of ${id}` : `${question} ${id}`);
      if (!isCovered && hit.length > lost) chosen.set(question, id);
      return Promise.resolve();
    },
    scroll: (direction) => moveBy(swipeOf(runsOn) * (direction === 'DOWN' ? 1 : -1)),
    drag: (from, to, ms) => moveBy(carried((from - to) * SCREEN, ms, runsOn)),
    write: never,
    erase: never,
    enter: never,
    open: never,
    launch: never,
    move: never,
    stop: never,
    picture: never,
    rest: () => Promise.resolve(),
  };
  const play = playerOn(phone);
  return {
    hit,
    play: (flow: string, env: Readonly<Record<string, string>>) =>
      play(path.join(__dirname, 'form', flow), { APP_ID: 'org.example.app', ...env }),
  };
}

const upTo = (end: number, step: number) =>
  Array.from({ length: Math.floor(end / step) + 1 }, (_one, at) => at * step);
const pagesOf = (step: number): readonly Page[] =>
  upTo(2_400, step).flatMap((before) =>
    [0, 20, 90, 300, 700, 1_500].map((after) => ({ before, after })),
  );

/** From one that stands still with the finger to one that runs on longer than any that was seen. */
const RUNS_ON = [0, 430, 520];

it.each([
  ['its ID', 'review', 'review-change.yaml', { CODE: 'c', PAGE: 'next' }],
  ['its question', 'choice', 'choose.yaml', { CODE: 'one', OPTION: 'c' }],
  ['its words', 'choice', 'respondent.yaml', { NAME: 'choice-c' }],
])('tap what they have scrolled to by %s, and never a bar over it', async (_by, row, flow, env) => {
  const missed = [];
  for (const page of pagesOf(17)) {
    for (const runsOn of RUNS_ON) {
      const { hit, play } = iphoneWith({ ...page, row, runsOn });
      await play(flow, env);
      if (hit.join() !== `field-one ${row}-c`) missed.push({ ...page, runsOn, hit });
    }
  }
  expect(missed).toEqual([]);
});

/** The page has gone on by itself, and the row is seen whole behind the bar at the top. */
it.each([
  ['its question', 'choose.yaml', { CODE: 'one', OPTION: 'c' }],
  ['its words', 'respondent.yaml', { NAME: 'choice-c' }],
])('tap what stands behind the bar at the top, by %s', async (_by, flow, env) => {
  const missed = [];
  for (const before of upTo(900, 60)) {
    for (const gone of upTo(300, 20)) {
      const { hit, play } = iphoneWith({ before, after: 1_500, movedBy: before + gone });
      await play(flow, env);
      if (hit.join() !== 'field-one choice-c') missed.push({ before, gone, hit });
    }
  }
  expect(missed).toEqual([]);
});

/** The list of the gallery, the self-check and the unfinished households have no button there. */
it('tap what they have scrolled to on a page that ends with the screen', async () => {
  const missed = [];
  for (const { before, after } of pagesOf(17)) {
    for (const movedBy of [0, before + WORDS + 2 * ROW]) {
      const { hit, play } = iphoneWith({ before, after, movedBy, end: SCREEN, row: 'review' });
      await play('review-change.yaml', { CODE: 'c', PAGE: 'next' });
      if (hit.join() !== 'field-one review-c') missed.push({ before, after, movedBy, hit });
    }
  }
  expect(missed).toEqual([]);
});

/** Of two with the same answers, one can stand in the open and the other behind a bar. */
it('choose under the question that they mean, wherever the other one stands', async () => {
  const missed = [];
  for (const page of pagesOf(23)) {
    for (const [CODE, movedBy] of [
      ['one', 0],
      ['two', 0],
      ['one', page.before],
      ['two', page.before + 90],
    ] as const) {
      const { hit, play } = iphoneWith({ ...page, movedBy, questions: ['one', 'two'] });
      await play('choose.yaml', { CODE, OPTION: 'a' });
      if (hit.at(-1) !== `field-${CODE} choice-a`) missed.push({ ...page, CODE, movedBy, hit });
    }
  }
  expect(missed).toEqual([]);
});

it('tap a choice once more only where the app says that it is not chosen', async () => {
  const page = { before: 300, after: 700 };
  const tapped = async (lost: number) => {
    const { hit, play } = iphoneWith({ ...page, lost });
    await play('choose.yaml', { CODE: 'one', OPTION: 'b' });
    return hit.length;
  };
  expect(await tapped(0)).toBe(1);
  expect(await tapped(1)).toBe(2);
  // Not a third time: an app that takes no taps is no matter for the flow.
  await expect(tapped(2)).rejects.toThrow(/tap-again: assertNotVisible .*was still in sight/);
});

/** The page has moved on, and an earlier question is answered again. */
it('go back to a question until it stands clear of the bar at the top', async () => {
  const missed = [];
  // One that fills more than half of the page: a swipe can go past it.
  const rows = [...CHOICES, 'd', 'e', 'f'];
  for (const page of pagesOf(97)) {
    for (const further of [0, 40, 130, 200, 600]) {
      for (const runsOn of RUNS_ON) {
        const { hit, play } = iphoneWith({ ...page, rows, movedBy: page.before + further, runsOn });
        await play('back-to.yaml', { CODE: 'one' });
        await play('choose.yaml', { CODE: 'one', OPTION: 'a' });
        if (hit.join() !== 'field-one choice-a') missed.push({ ...page, further, runsOn, hit });
      }
    }
  }
  expect(missed).toEqual([]);
});

/** Its whole frame never lies within the screen, and the page would move on to its end. */
it('find a question that is higher than the screen, at its beginning', async () => {
  const rows = Array.from({ length: 27 }, (_one, at) => `${at + 1}`);
  for (const page of pagesOf(43)) {
    const { hit, play } = iphoneWith({ ...page, rows });
    await play('unanswered.yaml', { CODE: 'one' });
    await play('choose.yaml', { CODE: 'one', OPTION: '1' });
    expect({ ...page, hit }).toEqual({ ...page, hit: ['field-one choice-1'] });
  }
});
