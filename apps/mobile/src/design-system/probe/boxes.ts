/** The parts of a drawn element that the probe reads; React Native's elements have them. */
export interface Box {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

export interface Drawn {
  readonly tagName: string;
  readonly parentElement: Drawn | null;
  getBoundingClientRect(): Box;
}

/** Half a point more or less is how a phone rounds, not a fault. */
const ROUNDING = 0.5;

/** What the lines of a text need, against the box that the text was given. */
export interface TextSize {
  readonly width: number;
  readonly height: number;
  /** Where its letters begin and end, from the left edge of its box. */
  readonly from: number;
  readonly to: number;
}

/** A space of our fonts, as a part of the size of the text. */
const SPACE = 0.288;

/**
 * Android counts the space at which it broke a line, and lets it stand over the edge. Nothing is
 * drawn there, so only the letters of a line need their place.
 */
export function textSize(
  lines: readonly { text: string; x: number; width: number; height: number }[],
  fontSize: number,
): TextSize {
  const letters = lines.map(({ text, x, width }) => {
    const spaces = text.length - text.trimEnd().length;
    return { x, width: width - spaces * SPACE * fontSize };
  });
  return {
    width: Math.max(0, ...letters.map(({ width }) => width)),
    height: lines.reduce((sum, { height }) => sum + height, 0),
    from: lines.length === 0 ? 0 : Math.min(...letters.map(({ x }) => x)),
    to: Math.max(0, ...letters.map(({ x, width }) => x + width)),
  };
}

const inside = (from: number, to: number, outerFrom: number, outerTo: number) =>
  from >= outerFrom - ROUNDING && to <= outerTo + ROUNDING;

const written = ({ left, top, right, bottom }: Box) =>
  [left, top, right, bottom].map((edge) => edge.toFixed(1)).join(',');

/**
 * Whether a part of the text is out of sight: it is larger than its own box, or it reaches out of
 * something around it. What stands in a scrolling page may be below the edge, never beside.
 * Gives the numbers that say so, and null when all of the text is seen.
 *
 * To the sides the letters count, not the box. A phone gives a text whole pixels, from the one in
 * which its place begins to the one in which it ends. So its box may be two pixels wider than what
 * is around it, 0.8 points on the phone of the matrix, and a line may fill them. Nobody sees that.
 */
export function clippedBy(text: Drawn, needed: TextSize): string | null {
  const box = text.getBoundingClientRect();
  const needs = `needs ${needed.width.toFixed(1)}x${needed.height.toFixed(1)}`;
  if (needed.width > box.right - box.left + ROUNDING) return `${needs} wide ${written(box)}`;
  if (needed.height > box.bottom - box.top + ROUNDING) return `${needs} high ${written(box)}`;

  const letters: Box = {
    left: box.left + needed.from,
    right: box.left + needed.to,
    top: box.top,
    bottom: box.bottom,
  };
  let scrolls = false;
  for (let around = text.parentElement; around !== null; around = around.parentElement) {
    // A sheet or a dialog is drawn over the page, not inside it.
    if (/modal/i.test(around.tagName)) return null;
    scrolls ||= /scroll/i.test(around.tagName);
    const outer = around.getBoundingClientRect();
    const out = `out ${written(letters)} ${around.tagName} ${written(outer)}`;
    const isInPlace = box.left > outer.left - 1 && box.right < outer.right + 1;
    if (!isInPlace && !inside(letters.left, letters.right, outer.left, outer.right)) return out;
    if (!scrolls && !inside(box.top, box.bottom, outer.top, outer.bottom)) return out;
  }
  return null;
}

/**
 * How many points of the page stand below the lower edge of what scrolls it. A sheet or a dialog
 * covers the page, so while one is open only what stands in it counts.
 */
export function pointsBelow(texts: readonly Drawn[]): number {
  const found = texts.map((text) => {
    let points = 0;
    let inside = text;
    for (let around = text.parentElement; around !== null; around = around.parentElement) {
      if (/modal/i.test(around.tagName)) return { points, covers: true };
      if (/scroll/i.test(around.tagName)) {
        points = inside.getBoundingClientRect().bottom - around.getBoundingClientRect().bottom;
      }
      inside = around;
    }
    return { points, covers: false };
  });
  const covering = found.filter(({ covers }) => covers);
  const seen = covering.length === 0 ? found : covering;
  return Math.max(0, ...seen.map(({ points }) => Math.floor(points)));
}

/** Whether a column is wider than it may be, or does not stand in the middle. */
export function isAstray(column: Drawn, most: number): boolean {
  const box = column.getBoundingClientRect();
  const around = column.parentElement?.getBoundingClientRect() ?? box;
  const uneven = Math.abs(box.left - around.left - (around.right - box.right));
  return box.right - box.left > most + ROUNDING || uneven > 2 * ROUNDING;
}

export function isSmall(pressable: Drawn, least: number): boolean {
  const box = pressable.getBoundingClientRect();
  return box.right - box.left < least - ROUNDING || box.bottom - box.top < least - ROUNDING;
}
