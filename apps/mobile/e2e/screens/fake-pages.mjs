/** The pages of the played phone that are longer than its display, at 200 percent on the `look`. */
import { Buffer } from 'node:buffer';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';

const [WIDTH, HEIGHT] = [540, 3840];
/** Between them stands the page. Above are the clock and the top bar, below the phone's handle. */
const [TOP, BOTTOM] = [200, 3700];
/** Rows of the page with an empty text field, where a finger begins that looks at nothing. */
const FIELD = [2990, 3150];
/** An Android phone takes the first of its way for a drag to begin, and does not move the page. */
const SLOP = 40;

/** How many rows of each stand below the display. */
const LONGER = {
  'gallery-foundations': { below: 4000 },
  // It moves once, and then something on it keeps the finger.
  'gallery-records': { below: 4000, keepsFrom: 2000 },
  'gallery-picker': { below: 3000, hasNoEnd: true },
  // It goes on by itself, whatever the finger does.
  'gallery-states': { below: 4500, slides: 2000 },
};

/** `file` keeps the page that is open. Gives how many points of it the app finds below, or 0. */
export function openLonger(file, page) {
  const [, name] = /^(.+)\.ready\.default\.kn\.light\.extraLarge\.200$/.exec(page) ?? [];
  const open = LONGER[name] ?? null;
  writeFileSync(file, JSON.stringify(open === null ? null : { ...open, at: 0, turn: 0 }));
  return open === null ? 0 : Math.floor(open.below / 1.5);
}

const openPage = (file) => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null);

/**
 * How far a page runs on when the finger has gone. An Android phone looks at its last moves, and
 * not at a rest after them. Only one more move makes it forget those before the rest.
 */
function runsOn(command) {
  const moves = command.split('sleep').findLast((part) => part.includes('MOVE'));
  const ways = [...moves.matchAll(/MOVE \d+ (\d+)/g)].map(([, y]) => Number(y));
  return 2 * (ways[0] - ways.at(-1));
}

/** A finger moves the page that is open, by the commands of one line. */
export function moveLonger(file, command) {
  const page = openPage(file);
  const ways = [...command.matchAll(/motionevent (\w+) \d+ (\d+)/g)].map(([, , y]) => Number(y));
  const begins = ways[0] + page.at;
  if (page.at >= page.keepsFrom || (begins >= FIELD[0] && begins < FIELD[1])) return;
  const own = runsOn(command) + (page.slides ?? 0);
  const at = page.at + ways[0] - ways.at(-1) - SLOP + own;
  writeFileSync(
    file,
    JSON.stringify({ ...page, at: page.hasNoEnd ? at : Math.min(at, page.below) }),
  );
}

function chunk(type, body) {
  const named = Buffer.concat([Buffer.from(type), body]);
  const [length, sum] = [Buffer.alloc(4), Buffer.alloc(4)];
  length.writeUInt32BE(body.length);
  sum.writeUInt32BE(crc32(named));
  return Buffer.concat([length, named, sum]);
}

/** What `screencap` writes of the page that is open. Each picture has another minute. */
export function drawLonger(file) {
  const page = openPage(file);
  if (page === null) return null;
  const { at, turn } = page;
  writeFileSync(file, JSON.stringify({ ...page, turn: turn + 1 }));
  const row = 1 + WIDTH * 3;
  const raw = Buffer.alloc(row * HEIGHT, 255);
  const paint = (y, from, to, grey) => raw.fill(grey, y * row + 1 + from * 3, y * row + 1 + to * 3);
  for (let y = 0; y < HEIGHT; y += 1) {
    raw[y * row] = 0;
    const onPage = y + at;
    if (y < TOP || y >= BOTTOM) {
      if (y >= 10 && y < 30) paint(y, 20 + (turn % 9) * 10, 100, 0);
      if (y >= 3800 && y < 3806) paint(y, 190, 350, turn % 2 === 0 ? 0 : 120);
      continue;
    }
    if (onPage >= FIELD[0] && onPage < FIELD[1]) {
      paint(y, 24, 27, 160);
      paint(y, 513, 516, 160);
    } else if (onPage % 90 < 50) {
      paint(y, 24, 100 + ((Math.floor(onPage / 90) * 7919) % 400), 40);
    }
    // The scroll bar comes and goes.
    if (turn % 2 === 0) paint(y, WIDTH - 6, WIDTH, 150);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(WIDTH, 0);
  header.writeUInt32BE(HEIGHT, 4);
  header.writeUInt8(8, 8);
  header.writeUInt8(2, 9);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 1 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
