/** @jest-environment node */
/**
 * An iPhone tells the whole frame of a thing also where a bar lies over it. Wherever something
 * stands on a page, however long the page is and however far it has been moved, the flows that
 * scroll to it and tap it must not press the bar in its place.
 */
import path from 'node:path';

import { middleOf, SCREEN } from './iphone-layout';
import { partInSight, playerOn, type Played, type Thing } from './player';

/** As the first run on GitHub's Mac had them. */
const [UNDER_THE_TOP_BAR, OVER_NEXT] = [159, 764];
const ROW = 56;

interface Page {
  /** From the beginning of the page to the question, and from its end to the end of the page. */
  readonly before: number;
  readonly after: number;
  readonly movedBy?: number;
  /** What the IDs of its rows begin with. */
  readonly row?: string;
  readonly rows?: readonly string[];
}
const CHOICES = ['a', 'b', 'c'];

/** One question on a page of an iPhone, and what the taps have hit. */
function iphoneWith({ before, after, movedBy = 0, row = 'choice', rows = CHOICES }: Page) {
  const question = 36 + rows.length * ROW;
  const room = OVER_NEXT - UNDER_THE_TOP_BAR;
  const most = Math.max(0, before + question + after - room);
  let moved = Math.min(movedBy, most);
  const hit: string[] = [];
  const thing = (id: string, depth: number, top: number, height: number): Thing => ({
    id,
    words: [`${id} by name`],
    selected: false,
    enabled: true,
    depth,
    frame: { top, height },
  });
  const look = () => {
    const top = UNDER_THE_TOP_BAR - moved + before;
    return [
      // Where a line of Review leads.
      ...(hit.length === 0 ? [] : [thing('step-next', 0, 0, SCREEN)]),
      thing('back', 1, 62, 48),
      thing('field-one', 1, top, question),
      ...rows.map((id, at) => thing(`${row}-${id}`, 2, top + 36 + at * ROW, ROW)),
      thing('next', 1, 777, 50),
    ].filter(({ frame }) => frame !== undefined && partInSight(frame, SCREEN) >= 0.1);
  };
  const never = () => Promise.reject(new Error('is not done here'));
  const phone: Played = {
    platform: 'iOS',
    height: SCREEN,
    patience: 40,
    look: () => Promise.resolve(look()),
    tap({ id, frame }) {
      const middle = frame === undefined ? 0 : middleOf(frame);
      const isCovered = middle < UNDER_THE_TOP_BAR || middle >= OVER_NEXT;
      hit.push(isCovered ? `a bar, instead of ${id}` : id);
      return Promise.resolve();
    },
    scroll(direction) {
      moved = Math.min(Math.max(moved + (direction === 'DOWN' ? 350 : -350), 0), most);
      return Promise.resolve();
    },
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

it.each([
  ['its ID', 'review', 'review-change.yaml', { CODE: 'c', PAGE: 'next' }],
  ['its question', 'choice', 'choose.yaml', { CODE: 'one', OPTION: 'c' }],
  ['its words', 'choice', 'respondent.yaml', { NAME: 'choice-c' }],
])('tap what they have scrolled to by %s, and never a bar over it', async (_by, row, flow, env) => {
  const missed = [];
  for (const page of pagesOf(11)) {
    const { hit, play } = iphoneWith({ ...page, row });
    await play(flow, env);
    if (hit.join() !== `${row}-c`) missed.push({ ...page, hit });
  }
  expect(missed).toEqual([]);
});

/** The page has moved on, and an earlier question is answered again. */
it('go back to a question until it stands clear of the bar at the top', async () => {
  const missed = [];
  for (const page of pagesOf(43)) {
    for (const further of [0, 40, 130, 200, 600]) {
      const { hit, play } = iphoneWith({ ...page, movedBy: page.before + further });
      await play('back-to.yaml', { CODE: 'one' });
      await play('choose.yaml', { CODE: 'one', OPTION: 'a' });
      if (hit.join() !== 'choice-a') missed.push({ ...page, further, hit });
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
    expect({ ...page, hit }).toEqual({ ...page, hit: ['choice-1'] });
  }
});
