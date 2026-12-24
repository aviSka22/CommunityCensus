/**
 * Where things stand on an iPhone, roughly: one under the other, as high as their styles and their
 * words make them. It is there for one rule that an Android phone does not have. An iPhone tells
 * the whole frame of a thing also where a bar lies over it, or where the list that holds it ends.
 */
import { isHiddenFromAccessibility } from '@testing-library/react-native';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import type { TestInstance } from 'test-renderer';

export interface Frame {
  readonly top: number;
  readonly height: number;
}
export const middleOf = ({ top, height }: Frame) => top + height / 2;

/** In points, as on the iPhone 17 of the job. Its own edges take some of it at both ends. */
export const SCREEN = 874;
const EDGES = { top: 62, bottom: 34 };
const LINE = { height: 28, letters: 36 };
/** So high above the lower end of a page the bar lies that says how far it has gone sideways. */
const SCROLL_BAR = 33;

/**
 * How far a finger moves a page that it leaves at this speed: the page runs on. The first runs on
 * GitHub's Mac say so much of a swipe of Maestro, over 350 points in 0.6 seconds, that it moved the
 * page by between 490 and 620.
 */
const RUNS_ON_MS = 430;
export const carried = (points: number, ms: number, runsOn = RUNS_ON_MS) =>
  Math.round(points + (points / ms) * runsOn);
/** Maestro's own swipe for a scroll goes from the middle of the screen to a tenth from its end. */
export const swipeOf = (runsOn?: number) => carried(SCREEN * 0.4, 601, runsOn);

/**
 * What an iPhone tells of the two bars of a page, also where there is nothing to scroll. Where the
 * page goes down to the end of the screen, the one at its side keeps clear of the round corners: on
 * the Mac it began 28 points below the bar at the top (the gallery on 6aaff70).
 */
export function scrollBarsOf({ from, to }: Pick<Window, 'from' | 'to'>) {
  const isToTheEnd = to >= SCREEN - EDGES.bottom;
  const side = isToTheEnd ? { top: from + 28, height: SCREEN - 62 - (from + 28) } : null;
  const end = isToTheEnd ? SCREEN - 1 : to;
  return [
    {
      words: ['0%', 'Vertical scroll bar, 1 page'],
      frame: side ?? { top: from, height: to - from },
    },
    {
      words: ['0%', 'Horizontal scroll bar, 1 page'],
      frame: { top: end - SCROLL_BAR, height: SCROLL_BAR },
    },
  ];
}

/** The part of the screen in which a page or a list moves. */
export interface Window {
  readonly from: number;
  readonly to: number;
  /** So far it can move. */
  readonly most: number;
}
export interface Layout {
  readonly frames: ReadonlyMap<TestInstance, Frame>;
  readonly windows: ReadonlyMap<TestInstance, Window>;
}

const isPiece = (child: TestInstance | string): child is TestInstance => typeof child !== 'string';
const isWindow = ({ type }: TestInstance) => type === 'RCTScrollView';
const letters = (piece: TestInstance): number =>
  piece.children.reduce((sum, one) => sum + (isPiece(one) ? letters(one) : one.length), 0);
const number = (value: unknown, otherwise = 0) => (typeof value === 'number' ? value : otherwise);
const sumOf = (all: readonly number[]) => all.reduce((sum, one) => sum + one, 0);

function styleOf(piece: TestInstance) {
  const style = StyleSheet.flatten(piece.props['style'] as StyleProp<ViewStyle>) ?? {};
  const around = number(style.paddingVertical, number(style.padding));
  return {
    above: number(style.paddingTop, around),
    below: number(style.paddingBottom, around),
    gap: number(style.gap, number(style.rowGap)),
    least: number(style.height, number(style.minHeight)),
    isRow: style.flexDirection === 'row',
    /** Over the others, and not one of the column. */
    isApart: style.position === 'absolute',
    /** No higher than what it holds, as a sheet is. Every other one with a window fills its room. */
    isShrunk: style.flexShrink === 1 && style.flexGrow !== 1,
    stands: style.justifyContent,
  };
}

/** `movedBy` says how far each page or list has been moved. */
export function layOut(root: TestInstance, movedBy: (window: TestInstance) => number): Layout {
  const cache = new WeakMap<TestInstance, boolean>();
  /** What a piece needs for all that it holds, also for what a window does not show. */
  const needs = new Map<TestInstance, number>();
  const withWindow = new Set<TestInstance>();
  const inside = (piece: TestInstance) =>
    piece.type === 'Text'
      ? []
      : piece.children.filter(isPiece).filter((one) => !isHiddenFromAccessibility(one, { cache }));
  const need = (piece: TestInstance) => needs.get(piece) ?? 0;
  const inColumn = (piece: TestInstance) => inside(piece).filter((one) => !styleOf(one).isApart);

  function measure(piece: TestInstance) {
    inside(piece).forEach(measure);
    const { above, below, gap, least, isRow } = styleOf(piece);
    const each = inColumn(piece).map(need);
    const all = isRow ? Math.max(0, ...each) : sumOf(each) + gap * Math.max(0, each.length - 1);
    const words = Math.max(1, Math.ceil(letters(piece) / LINE.letters)) * LINE.height;
    needs.set(piece, Math.max(least, (piece.type === 'Text' ? words : all) + above + below));
    if (isWindow(piece) || inside(piece).some((one) => withWindow.has(one))) withWindow.add(piece);
  }
  measure(root);

  const heightIn = (piece: TestInstance, room: number) => {
    if (!withWindow.has(piece)) return need(piece);
    return styleOf(piece).isShrunk ? Math.min(need(piece), room) : room;
  };
  const frames = new Map<TestInstance, Frame>();
  const windows = new Map<TestInstance, Window>();
  function place(piece: TestInstance, top: number, room: number) {
    const height = heightIn(piece, room);
    frames.set(piece, { top, height });
    const { above, below, gap, isRow, stands } = styleOf(piece);
    let next = top + above;
    if (isWindow(piece)) {
      const most = Math.max(0, need(piece) - height);
      windows.set(piece, { from: top, to: top + height, most });
      next -= Math.min(movedBy(piece), most);
    }
    const column = inColumn(piece);
    const gaps = gap * Math.max(0, column.length - 1);
    const free = height - above - below;
    const taken = sumOf(column.filter((one) => !withWindow.has(one)).map(need)) + gaps;
    const heights = column.map((one) => heightIn(one, isRow ? free : free - taken));
    if (withWindow.has(piece) && !isWindow(piece) && !isRow) {
      const over = free - sumOf(heights) - gaps;
      if (stands === 'flex-end') next += over;
      if (stands === 'center') next += over / 2;
    }
    column.forEach((one, at) => {
      place(one, next, heights[at] ?? 0);
      if (!isRow) next += (heights[at] ?? 0) + gap;
    });
    for (const one of inside(piece)) if (styleOf(one).isApart) place(one, top, height);
  }
  place(root, EDGES.top, SCREEN - EDGES.top - EDGES.bottom);
  return { frames, windows };
}
