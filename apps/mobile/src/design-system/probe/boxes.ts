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
}

/** A space of our fonts, as a part of the size of the text. */
const SPACE = 0.288;

/**
 * Android counts the space at which it broke a line, and lets it stand over the edge. Nothing is
 * drawn there, so only the letters of a line need their place.
 */
export function textSize(
  lines: readonly { text: string; width: number; height: number }[],
  fontSize: number,
): TextSize {
  const letters = ({ text, width }: { text: string; width: number }) =>
    width - (text.length - text.trimEnd().length) * SPACE * fontSize;
  return {
    width: Math.max(0, ...lines.map(letters)),
    height: lines.reduce((sum, { height }) => sum + height, 0),
  };
}

const inside = (from: number, to: number, outerFrom: number, outerTo: number) =>
  from >= outerFrom - ROUNDING && to <= outerTo + ROUNDING;

const written = ({ left, top, right, bottom }: Box) =>
  [left, top, right, bottom].map((edge) => edge.toFixed(1)).join(',');

/**
 * Whether a part of the text is out of sight: it is larger than its own box, or its box reaches
 * out of something around it. What stands in a scrolling page may be below the edge, never beside.
 * Gives the numbers that say so, and null when all of the text is seen.
 */
export function clippedBy(text: Drawn, needed: TextSize): string | null {
  const box = text.getBoundingClientRect();
  const needs = `needs ${needed.width.toFixed(1)}x${needed.height.toFixed(1)}`;
  if (needed.width > box.right - box.left + ROUNDING) return `${needs} wide ${written(box)}`;
  if (needed.height > box.bottom - box.top + ROUNDING) return `${needs} high ${written(box)}`;

  let scrolls = false;
  for (let around = text.parentElement; around !== null; around = around.parentElement) {
    // A sheet or a dialog is drawn over the page, not inside it.
    if (/modal/i.test(around.tagName)) return null;
    scrolls ||= /scroll/i.test(around.tagName);
    const outer = around.getBoundingClientRect();
    const out = `out ${written(box)} ${around.tagName} ${written(outer)}`;
    if (!inside(box.left, box.right, outer.left, outer.right)) return out;
    if (!scrolls && !inside(box.top, box.bottom, outer.top, outer.bottom)) return out;
  }
  return null;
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
