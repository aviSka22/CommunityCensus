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

const inside = (from: number, to: number, outerFrom: number, outerTo: number) =>
  from >= outerFrom - ROUNDING && to <= outerTo + ROUNDING;

/**
 * Whether a part of the text is out of sight: it is larger than its own box, or its box reaches
 * out of something around it. What stands in a scrolling page may be below the edge, never beside.
 */
export function isClipped(text: Drawn, needed: TextSize): boolean {
  const box = text.getBoundingClientRect();
  if (needed.width > box.right - box.left + ROUNDING) return true;
  if (needed.height > box.bottom - box.top + ROUNDING) return true;

  let scrolls = false;
  for (let around = text.parentElement; around !== null; around = around.parentElement) {
    // A sheet or a dialog is drawn over the page, not inside it.
    if (/modal/i.test(around.tagName)) return false;
    scrolls ||= /scroll/i.test(around.tagName);
    const outer = around.getBoundingClientRect();
    if (!inside(box.left, box.right, outer.left, outer.right)) return true;
    if (!scrolls && !inside(box.top, box.bottom, outer.top, outer.bottom)) return true;
  }
  return false;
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
