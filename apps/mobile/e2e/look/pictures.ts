/**
 * The pictures of the session's look (S04, PA-52), small enough for the log of a job: PNGs in
 * sixteen greys, as wide as they were and without the empty end of the page.
 */
import { crc32, deflateSync, inflateSync } from 'node:zlib';

const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
/** The channels of an 8-bit PNG with colours, by its colour type. */
const CHANNELS: Readonly<Record<number, number>> = { 2: 3, 6: 4 };
/** Rows that stay below the last one that differs from the end of the page. */
const MARGIN = 24;
/** Characters of a line of the log. */
const LINE = 8000;

export interface Greys {
  readonly width: number;
  readonly height: number;
  /** One byte for each pixel, from 0 to 15. */
  readonly pixels: Uint8Array;
}

/**
 * What a PNG takes for a byte, by the filter of its row and the bytes around it. It is asked eight
 * million times for one picture, so nothing here makes an object.
 */
function guessOf(filter: number, left: number, up: number, corner: number): number {
  if (filter === 1) return left;
  if (filter === 2) return up;
  if (filter === 3) return (left + up) >> 1;
  if (filter !== 4) return 0;
  const a = Math.abs(up - corner);
  const b = Math.abs(left - corner);
  const c = Math.abs(left + up - 2 * corner);
  if (a <= b && a <= c) return left;
  return b <= c ? up : corner;
}

/** Reads what `screencap` writes: 8 bits for each colour, not interlaced. */
export function readPicture(png: Buffer): Greys {
  if (!png.subarray(0, 8).equals(SIGNATURE)) throw new Error('This is no PNG.');
  const data: Buffer[] = [];
  let header: Buffer = Buffer.alloc(13);
  for (let at = 8; at < png.length;) {
    const length = png.readUInt32BE(at);
    const type = png.toString('latin1', at + 4, at + 8);
    const body = png.subarray(at + 8, at + 8 + length);
    if (type === 'IHDR') header = body;
    if (type === 'IDAT') data.push(body);
    at += 12 + length;
  }
  const [width, height] = [header.readUInt32BE(0), header.readUInt32BE(4)];
  const step = CHANNELS[header.readUInt8(9)];
  if (step === undefined || header.readUInt8(8) !== 8 || header.readUInt8(12) !== 0) {
    throw new Error('A picture has 8 bits for each colour, with colours, not interlaced.');
  }
  const raw = inflateSync(Buffer.concat(data));
  const row = width * step;
  const bytes = new Uint8Array(row * height);
  const pixels = new Uint8Array(width * height);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (row + 1)] ?? 0;
    for (let x = 0; x < row; x += 1) {
      const here = y * row + x;
      const left = x < step ? 0 : (bytes[here - step] ?? 0);
      const up = y === 0 ? 0 : (bytes[here - row] ?? 0);
      const corner = x < step || y === 0 ? 0 : (bytes[here - row - step] ?? 0);
      bytes[here] = (raw[y * (row + 1) + 1 + x] ?? 0) + guessOf(filter, left, up, corner);
    }
    for (let x = 0; x < width; x += 1) {
      const at = y * row + x * step;
      const light =
        0.299 * (bytes[at] ?? 0) + 0.587 * (bytes[at + 1] ?? 0) + 0.114 * (bytes[at + 2] ?? 0);
      pixels[y * width + x] = Math.round(light / 17);
    }
  }
  return { width, height, pixels };
}

/** One row of a picture, without the right edge: the scroll bar comes and goes there. */
const rowOf = ({ width, pixels }: Greys, y: number) =>
  pixels.subarray(y * width, y * width + Math.round(width * 0.95));

const isSame = (before: Greys, was: number, now: Greys, is: number) =>
  Buffer.compare(rowOf(before, was), rowOf(now, is)) === 0;

/**
 * Whether the page stands elsewhere than in the picture before. Then most rows with words differ.
 * A few that do are something small that changed where it stood, as the phone's clock does.
 */
export function hasMoved(before: Greys, now: Greys): boolean {
  let others = 0;
  for (let y = 0; y < now.height; y += 1) if (!isSame(before, y, now, y)) others += 1;
  return others > now.height * 0.05;
}

/** So high are the edges above and below, with the phone's own clock and its line for gestures. */
const EDGE = 0.1;

/**
 * How many rows the page moved up by. The bars around it stay, so it stands where the two pictures
 * differ, and all that both of them show of it is the same. Null where that is less than an edge:
 * then the page may have moved past something that is in neither. Two things that look alike, as
 * the same answers of two people do, are no proof, so it has to be all of it.
 */
export function movedUp(before: Greys, now: Greys): number | null {
  const edge = Math.round(now.height * EDGE);
  let [top, end] = [edge, now.height - edge];
  while (top < end && isSame(before, top, now, top)) top += 1;
  while (end > top && isSame(before, end - 1, now, end - 1)) end -= 1;
  for (let by = 1; by <= end - top - edge; by += 1) {
    let y = top;
    while (y + by < end && isSame(before, y + by, now, y)) y += 1;
    if (y + by === end) return by;
  }
  return null;
}

/** Rows without anything, one below the other, that leave room for the tip of a finger. */
const GAP = 8;

/**
 * Where a finger may begin to move the page up: in its lower part, in the middle of the first gap
 * from below. There is no button there to press, and no text field, which would keep the finger for
 * its own text. Without a gap it is the lowest row of that part.
 */
export function rowForFinger(picture: Greys): number {
  const highest = Math.round(picture.height * 0.7);
  const lowest = Math.round(picture.height * 0.8);
  let empty = 0;
  for (let y = lowest; y >= highest; y -= 1) {
    const row = rowOf(picture, y);
    empty = row.every((grey) => grey === row[0]) ? empty + 1 : 0;
    if (empty === GAP) return y + GAP / 2;
  }
  return lowest;
}

/** Without the rows at the end that all look like the last one. */
export function withoutEmptyEnd({ width, height, pixels }: Greys): Greys {
  const rowAt = (y: number) => pixels.subarray(y * width, (y + 1) * width);
  const last = Buffer.from(rowAt(height - 1));
  let end = height - 1;
  while (end > 0 && last.equals(rowAt(end - 1))) end -= 1;
  const kept = Math.min(height, end + MARGIN);
  return { width, height: kept, pixels: pixels.subarray(0, kept * width) };
}

function chunk(type: string, body: Buffer): Buffer {
  const named = Buffer.concat([Buffer.from(type, 'latin1'), body]);
  const [length, sum] = [Buffer.alloc(4), Buffer.alloc(4)];
  length.writeUInt32BE(body.length);
  sum.writeUInt32BE(crc32(named));
  return Buffer.concat([length, named, sum]);
}

/** A PNG with four bits for each pixel. */
export function writePicture({ width, height, pixels }: Greys): Buffer {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.writeUInt8(4, 8);
  const row = Math.ceil(width / 2);
  const raw = Buffer.alloc((row + 1) * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const at = y * (row + 1) + 1 + (x >> 1);
      const grey = pixels[y * width + x] ?? 0;
      raw[at] = (raw[at] ?? 0) | (x % 2 === 0 ? grey << 4 : grey);
    }
  }
  const data = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    SIGNATURE,
    chunk('IHDR', header),
    chunk('IDAT', data),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/** The lines of the log for one picture. */
export function linesOf(name: string, png: Buffer): string[] {
  const text = writePicture(withoutEmptyEnd(readPicture(png))).toString('base64');
  const parts = Math.ceil(text.length / LINE);
  return Array.from(
    { length: parts },
    (_, at) => `picture ${name} ${at + 1}/${parts} ${text.slice(at * LINE, (at + 1) * LINE)}`,
  );
}

/** The pictures that stand in a log. Fails where a part of one is missing. */
export function picturesIn(log: string): Map<string, Buffer> {
  const parts = new Map<string, string[]>();
  for (const [, name = '', part, of, text = ''] of log.matchAll(
    /\bpicture (\S+) (\d+)\/(\d+) ([A-Za-z0-9+/=]+)/gu,
  )) {
    const own = parts.get(name) ?? Array.from({ length: Number(of) }, () => '');
    own[Number(part) - 1] = text;
    parts.set(name, own);
  }
  return new Map(
    [...parts].map(([name, own]) => {
      if (own.includes('')) throw new Error(`${name} is not whole in this log.`);
      return [name, Buffer.from(own.join(''), 'base64')];
    }),
  );
}
