/** The pictures of what stands below the first one, where a page is longer than the display. */
import { hasMoved, movedUp, readPicture, rowForFinger } from '../look/pictures.ts';

/** Each time the page moves up by this part of the display. The rest stands in both pictures. */
const STEP = 3 / 5;
/** A page that goes on after so many more pictures is one whose end nobody has seen. */
const MOST = 10;
/** The app tells the length of a page in whole points. Nothing on a page is as low as this. */
const ROUNDING = 10;

export interface Phone {
  readonly picture: () => Buffer;
  /** Moves the page up by so many rows, with a finger that begins at the first one. */
  readonly moveUp: (from: number, rows: number) => void;
}

export interface Rest {
  readonly pictures: readonly Buffer[];
  /** Those of them, from 0, that show nothing of the one before: the page moved past a part. */
  readonly gaps: readonly number[];
  /** False when a part of the page is in none of them: its end, or what it moved past. */
  readonly isWhole: boolean;
}

/**
 * Moves the page up until it stands still, with a picture after each time. The app has said how
 * many rows of it are `below` the display, and the pictures have to follow each other as far as
 * that. So a page that stands still too early, because something else took the finger, does not
 * pass for one that is at its end, nor one that ran on for one that was seen.
 */
export function restOf(first: Buffer, below: number, phone: Phone): Rest {
  const pictures: Buffer[] = [];
  const gaps: number[] = [];
  let seen = 0;
  let last = readPicture(first);
  const rows = Math.round(last.height * STEP);
  while (pictures.length < MOST) {
    phone.moveUp(rowForFinger(last), rows);
    const picture = phone.picture();
    const now = readPicture(picture);
    if (!hasMoved(last, now)) return { pictures, gaps, isWhole: seen >= below - ROUNDING };
    const by = movedUp(last, now);
    if (by === null) gaps.push(pictures.length);
    seen += by ?? 0;
    pictures.push(picture);
    last = now;
  }
  return { pictures, gaps, isWhole: false };
}
