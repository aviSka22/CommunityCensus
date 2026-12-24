/** @jest-environment node */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { crc32, deflateSync, inflateSync } from 'node:zlib';

import {
  hasMoved,
  linesOf,
  movedUp,
  picturesIn,
  readPicture,
  rowForFinger,
  withoutEmptyEnd,
  writePicture,
} from './pictures';

const WIDTH = 37;
const HEIGHT = 90;
/** The last row that is not empty. */
const LAST = 40;

/** Noise in greys that fall on one of the sixteen, above an end of white. */
const greyAt = (x: number, y: number) => (y > LAST ? 15 : (x * 7 + y * 13 + ((x * y) % 5)) % 16);

const chunk = (type: string, body: Buffer) => {
  const named = Buffer.concat([Buffer.from(type), body]);
  const [length, sum] = [Buffer.alloc(4), Buffer.alloc(4)];
  length.writeUInt32BE(body.length);
  sum.writeUInt32BE(crc32(named));
  return Buffer.concat([length, named, sum]);
};

/** What a phone writes: 8 bits for each colour, each row with another one of the five filters. */
function screenshot(channels: 3 | 4, filterOf = (y: number) => y % 5): Buffer {
  const row = WIDTH * channels;
  const plain = Array.from({ length: HEIGHT }, (_, y) =>
    Array.from({ length: row }, (__, at) =>
      at % channels === 3 ? 255 : greyAt(Math.floor(at / channels), y) * 17,
    ),
  );
  const raw = plain.flatMap((bytes, y) => {
    const filter = filterOf(y);
    return [
      filter,
      ...bytes.map((byte, at) => {
        const left = bytes[at - channels] ?? 0;
        const up = plain[y - 1]?.[at] ?? 0;
        const corner = at < channels ? 0 : (plain[y - 1]?.[at - channels] ?? 0);
        const near = [left, up, corner].reduce((best, one) =>
          Math.abs(left + up - corner - one) < Math.abs(left + up - corner - best) ? one : best,
        );
        const guess = [0, left, up, Math.floor((left + up) / 2), near][filter] ?? 0;
        return (byte - guess + 256) % 256;
      }),
    ];
  });
  const header = Buffer.alloc(13);
  header.writeUInt32BE(WIDTH, 0);
  header.writeUInt32BE(HEIGHT, 4);
  header.writeUInt8(8, 8);
  header.writeUInt8(channels === 4 ? 6 : 2, 9);
  const data = deflateSync(Buffer.from(raw));
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    // Android cuts its data into more than one piece.
    chunk('IDAT', data.subarray(0, 50)),
    chunk('IDAT', data.subarray(50)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/** The greys of a picture that `writePicture` made, two in each byte. */
function greysOf(png: Buffer): number[][] {
  const [width, height] = [png.readUInt32BE(16), png.readUInt32BE(20)];
  const raw = inflateSync(png.subarray(41, 41 + png.readUInt32BE(33)));
  const row = Math.ceil(width / 2) + 1;
  return Array.from({ length: height }, (_, y) =>
    Array.from({ length: width }, (__, x) => {
      const both = raw[y * row + 1 + (x >> 1)] ?? 0;
      return x % 2 === 0 ? both >> 4 : both & 15;
    }),
  );
}

describe('a picture for the look', () => {
  it.each([3, 4] as const)('is the screenshot in sixteen greys (%i channels)', (channels) => {
    const greys = greysOf(writePicture(readPicture(screenshot(channels))));
    expect(greys).toHaveLength(HEIGHT);
    expect(greys).toEqual(
      Array.from({ length: HEIGHT }, (_, y) =>
        Array.from({ length: WIDTH }, (__, x) => greyAt(x, y)),
      ),
    );
  });

  it('ends a little below the last thing on the page', () => {
    const { width, height } = withoutEmptyEnd(readPicture(screenshot(4)));
    expect(width).toBe(WIDTH);
    expect(height).toBeGreaterThan(LAST + 1);
    expect(height).toBeLessThan(HEIGHT);
  });

  it('is refused where it is another kind of file', () => {
    expect(() => readPicture(Buffer.from('no picture at all'))).toThrow('no PNG');
    expect(() => readPicture(writePicture(readPicture(screenshot(4))))).toThrow('8 bits');
  });
});

describe('two pictures of one page', () => {
  const [width, height] = [100, 400];
  /** Lines of words, each of its own length, with eight empty rows between them, and `paint`. */
  function seen(at = 0, paint = (_x: number, _y: number): number | null => null) {
    const end = (y: number) => 60 + (y % 7) + (Math.floor(y / 20) % 13);
    const words = (x: number, y: number) => (y % 20 < 12 && x > 5 && x < end(y) ? 0 : 15);
    const pixels = Uint8Array.from({ length: width * height }, (_, index) => {
      const [x, y] = [index % width, Math.floor(index / width)];
      return paint(x, y) ?? words(x, y + at);
    });
    return { width, height, pixels };
  }

  it('show that it moved, far or only a little', () => {
    expect(hasMoved(seen(), seen(240))).toBe(true);
    expect(hasMoved(seen(), seen(3))).toBe(true);
  });

  it('show that it stands still, although the clock goes on and the scroll bar does not stay', () => {
    // Beside the words, or it would be black on black.
    const clock = (minute: number) => seen(0, (x, y) => (y < 12 && x === minute ? 0 : null));
    expect(hasMoved(clock(80), clock(81))).toBe(false);
    const scrollBar = seen(0, (x) => (x > 95 ? 8 : null));
    expect(hasMoved(scrollBar, seen())).toBe(false);
  });

  it('show how far it moved between its bars, or that they share too little of it to say', () => {
    /** The answers of a person stand on top, from the row `from`. */
    const page = (at: number, from = height) =>
      seen(at, (x, y) => {
        if (y < 60 || y >= 340) return (x + y) % 16;
        return y >= from && y < from + 30 ? ((y - from) * x) % 16 : null;
      });
    expect(movedUp(page(0), page(3))).toBe(3);
    expect(movedUp(page(0), page(200))).toBe(200);
    expect(movedUp(page(0), page(270))).toBeNull();
    // Somebody else with the same answers, far below, is no proof that nothing stood between them.
    expect(movedUp(page(0, 310), page(900, 60))).toBeNull();
  });

  it('give a finger a row between two things, never one of a text field while there is another', () => {
    const field = (from: number) =>
      seen(0, (x, y) => (y < from || y > 330 ? null : x === 5 || x === 90 ? 6 : 15));
    expect(rowForFinger(seen())).toBe(316);
    expect(rowForFinger(field(305))).toBe(296);
    expect(rowForFinger(field(270))).toBe(320);
  });
});

describe('the log of a job', () => {
  const lines = linesOf('home.ready', screenshot(4));
  /** GitHub sets the time before each line. */
  const log = [...lines, 'something else', ...linesOf('saved.ready', screenshot(3))]
    .map((line) => `2026-01-01T00:00:00.0000000Z ${line}`)
    .join('\r\n');

  it('gives every picture back as it was', () => {
    const pictures = picturesIn(log);
    expect([...pictures.keys()]).toEqual(['home.ready', 'saved.ready']);
    const small = writePicture(withoutEmptyEnd(readPicture(screenshot(4))));
    expect(pictures.get('home.ready')?.equals(small)).toBe(true);
  });

  it('is refused where a part of a picture is missing', () => {
    const [first = ''] = lines;
    expect(() => picturesIn(first.replace(' 1/1 ', ' 2/2 '))).toThrow('home.ready is not whole');
  });
});

describe('the command', () => {
  const folder = mkdtempSync(path.join(tmpdir(), 'look-'));
  afterAll(() => rmSync(folder, { recursive: true }));
  const run = (...args: string[]) =>
    spawnSync(
      process.execPath,
      ['--disable-warning=MODULE_TYPELESS_PACKAGE_JSON', path.join(__dirname, 'run.ts'), ...args],
      { encoding: 'utf8' },
    );

  it('writes the pictures of a folder, and reads them out of the log', () => {
    writeFileSync(path.join(folder, 'home.ready.png'), screenshot(4));
    writeFileSync(path.join(folder, 'home.ready.2.png'), screenshot(3));
    writeFileSync(path.join(folder, 'keys.json'), '{}');
    const { status, stdout } = run('write', folder);
    expect(status).toBe(0);
    const log = path.join(folder, 'job.log');
    writeFileSync(log, stdout);
    const back = path.join(folder, 'back');
    expect(run('read', log, back).status).toBe(0);
    expect(readdirSync(back).sort()).toEqual(['home.ready.2.png', 'home.ready.png']);
    expect(readFileSync(path.join(back, 'home.ready.png')).subarray(1, 4).toString()).toBe('PNG');
  });

  it('fails where the log has no picture, and where it is not told what to do', () => {
    const empty = path.join(folder, 'empty.log');
    writeFileSync(empty, 'nothing here');
    expect(run('read', empty, path.join(folder, 'none')).status).toBe(1);
    expect(run('look').status).toBe(2);
  });
});
