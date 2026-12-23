/** @jest-environment node */
import { clippedBy, isAstray, isSmall, pointsBelow, textSize, type Drawn } from './boxes';
import { brokenWords } from './broken-words';

describe('broken words', () => {
  it.each([
    ['one line', 'ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ', ['ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ'], 0],
    ['lines that end at a space', 'ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ ಈಗ', ['ಮತ್ತೆ ', 'ಪ್ರಯತ್ನಿಸಿ ', 'ಈಗ'], 0],
    ['lines without their space', 'ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ', ['ಮತ್ತೆ', 'ಪ್ರಯತ್ನಿಸಿ'], 0],
    ['a planted broken word', 'ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ', ['ಮತ್ತೆ ಪ್ರಯ', 'ತ್ನಿಸಿ'], 1],
    ['a word broken twice', 'Announcements', ['Annou', 'nceme', 'nts'], 1],
    ['two broken words', 'Announcements everywhere', ['Announce', 'ments every', 'where'], 2],
    [
      'a line that ends at a hyphen or a slash',
      'date-of-birth/age',
      ['date-', 'of-birth/', 'age'],
      0,
    ],
    ['a line break of the text itself', 'one\n\ntwo', ['one\n', '\n', 'two'], 0],
    ['the same word again', 'ab ab ab', ['ab ', 'ab ', 'ab'], 0],
    ['no text', '', [], 0],
    ['lines of another text', 'Back', ['Next'], 1],
    ['a line that is not reported', 'Back to the list', ['Back to '], 1],
  ])('%s', (_name, shown, lines, count) => {
    expect(brokenWords(shown, lines)).toBe(count);
  });
});

function box(
  [left, top, width, height]: readonly [number, number, number, number],
  parentElement: Drawn | null = null,
  tagName = 'RN:View',
): Drawn {
  const rect = { left, top, right: left + width, bottom: top + height };
  return { tagName, parentElement, getBoundingClientRect: () => rect };
}

const line = (text: string, width: number, x = 0) => ({ text, x, width, height: 48 });

describe('what a text needs', () => {
  it('is the place of its letters, not of the space at which a line was broken', () => {
    const lines = [line('Does the family agree ', 382.9), line('to be counted?', 240)];
    const widest = expect.closeTo(372.5, 1);
    expect(textSize(lines, 36)).toEqual({ width: widest, height: 96, from: 0, to: widest });
    const one = { width: 60, height: 96, from: 0, to: 60 };
    expect(textSize([line('one', 60), line('', 0)], 36)).toEqual(one);
    expect(textSize([], 36)).toEqual({ width: 0, height: 0, from: 0, to: 0 });
  });

  it('is from its first letter to its last, also where the lines stand in the middle', () => {
    const lines = [line('one', 60, 70), line('and one more', 180, 10)];
    expect(textSize(lines, 36)).toEqual({ width: 180, height: 96, from: 10, to: 190 });
  });

  it('is more than its box when its letters reach out, with or without such a space', () => {
    const drawn = box([16, 16, 379, 96]);
    expect(clippedBy(drawn, textSize([line('Does the family agree ', 389.8)], 36))).toBeNull();
    for (const text of ['Does the family agree ', 'Does the family agree']) {
      expect(clippedBy(drawn, textSize([line(text, 391)], 36))).toContain('wide 16.0,16.0');
    }
  });
});

describe('boxes', () => {
  const isClipped = (...drawn: Parameters<typeof clippedBy>) => clippedBy(...drawn) !== null;
  const window = box([0, 0, 320, 568]);
  const fits = { width: 100, height: 24, from: 0, to: 100 };

  it('a text inside everything around it is not clipped', () => {
    expect(isClipped(box([16, 16, 288, 24], window), fits)).toBe(false);
  });

  it('a text larger than its own box is clipped', () => {
    expect(isClipped(box([16, 16, 288, 24], window), { ...fits, height: 48 })).toBe(true);
    expect(isClipped(box([16, 16, 80, 24], window), fits)).toBe(true);
  });

  it('a text that a parent cuts is clipped, however far up the parent is', () => {
    const bar = box([0, 0, 320, 40], window);
    const inner = box([0, 0, 320, 60], bar);
    expect(isClipped(box([0, 30, 100, 24], inner), fits)).toBe(true);
    expect(isClipped(box([260, 0, 100, 24], window), fits)).toBe(true);
  });

  it('a text below the edge of a scrolling page is not clipped, and beside it is', () => {
    const scrolling = box([0, 0, 320, 300], window, 'RN:ScrollView');
    const content = box([0, 0, 320, 2000], scrolling);
    expect(isClipped(box([0, 1500, 100, 24], content), fits)).toBe(false);
    expect(isClipped(box([260, 1500, 100, 24], box([0, 0, 400, 2000], scrolling)), fits)).toBe(
      true,
    );
  });

  it('a page goes on below the edge of what scrolls it, by its last point and not by its texts', () => {
    const scrolling = box([0, 40, 320, 460], window, 'RN:ScrollView');
    const content = (height: number) => box([0, 40, 320, height], scrolling);
    const text = (page: Drawn) => box([16, 56, 288, 24], page);
    const title = box([16, 8, 288, 24], window);
    expect(pointsBelow([title, text(content(2000))])).toBe(1540);
    // Half a point is how a phone rounds, and a short page fills what scrolls it.
    expect(pointsBelow([title, text(content(460.5))])).toBe(0);
    expect(pointsBelow([title, text(content(200))])).toBe(0);
    expect(pointsBelow([title])).toBe(0);
    expect(pointsBelow([])).toBe(0);
  });

  it('a page under an open sheet does not go on, but the words of the sheet may', () => {
    const page = box([0, 0, 320, 2000], box([0, 0, 320, 568], window, 'RN:ScrollView'));
    const modal = box([0, 0, 320, 568], window, 'RN:ModalHostView');
    const sheet = (height: number) =>
      box([0, 100, 320, height], box([0, 100, 320, 400], modal, 'RN:ScrollView'));
    const text = (around: Drawn) => box([16, 116, 288, 24], around);
    expect(pointsBelow([text(page)])).toBe(1432);
    expect(pointsBelow([text(page), text(sheet(400))])).toBe(0);
    expect(pointsBelow([text(page), text(sheet(430))])).toBe(30);
  });

  it('says by how much, and what cuts it', () => {
    expect(clippedBy(box([16, 16, 80, 24], window), fits)).toBe(
      'needs 100.0x24.0 wide 16.0,16.0,96.0,40.0',
    );
    expect(clippedBy(box([16, 16, 100, 20], window), fits)).toContain('high');
    expect(clippedBy(box([260, 0, 100, 24], window), fits)).toBe(
      'out 260.0,0.0,360.0,24.0 RN:View 0.0,0.0,320.0,568.0',
    );
  });

  const wide = (width: number, x = 0) => textSize([line('one', width, x)], 36);

  it('a text is clipped when its letters stand beside something, not when only its box does', () => {
    const text = (left: number, width: number) => box([left, 0, width, 48], window);
    expect(isClipped(text(16, 330), wide(304))).toBe(false);
    expect(isClipped(text(16, 330), wide(305))).toBe(true);
    expect(isClipped(text(16, 305), wide(305))).toBe(true);
    expect(isClipped(text(-20, 300), wide(200, 20))).toBe(false);
    expect(isClipped(text(-20, 300), wide(200, 19))).toBe(true);
  });

  /**
   * A text that takes the full width of the View around it, on the phone of the matrix: from the
   * edges of the View, in pixels, to the boxes that Yoga makes of them (`PixelGrid.cpp`).
   */
  function onPhone(left: number, right: number, tooWide = 0) {
    const density = 2.625;
    const points = (from: number, to: number) =>
      [from / density, 0, (to - from) / density, 48] as const;
    const from = Math.round(left);
    const needs = right - left + tooWide * density;
    const isWhole = Math.abs(needs - Math.round(needs)) < 0.001;
    const given = isWhole ? Math.round(needs) : Math.ceil(left + needs) - Math.floor(left);
    const text = box(points(from, from + given), box(points(from, Math.round(right))));
    return { text, needs: needs / density, given: given / density };
  }

  it('the words of a card are not clipped, although their box is two pixels wider', () => {
    // They have their place from pixel 86.625 to 993.375, and are given 908 pixels for 906.75.
    const { text, needs, given } = onPhone(86.625, 993.375);
    const right = ({ getBoundingClientRect }: Drawn) => getBoundingClientRect().right.toFixed(1);
    expect([text, text.parentElement as Drawn].map(right)).toEqual(['379.0', '378.3']);
    expect([needs, given].map((width) => width.toFixed(1))).toEqual(['345.4', '345.9']);
    expect(clippedBy(text, wide(needs))).toBeNull();
    expect(clippedBy(text, wide(given))).toBeNull();
  });

  it('the words of a card are clipped when they need one point more than it has', () => {
    const { text, needs } = onPhone(86.625, 993.375, 1);
    expect(clippedBy(text, wide(needs))).toBe(
      'out 33.1,0.0,379.6,48.0 RN:View 33.1,0.0,378.3,48.0',
    );
  });

  it('a line that fills the pixels of its text is not clipped, wherever they begin and end', () => {
    const parts = Array.from({ length: 40 }, (_, at) => at / 40);
    for (const left of parts) {
      for (const right of parts) {
        const { text, given } = onPhone(86 + left, 993 + right);
        expect(clippedBy(text, wide(given))).toBeNull();
      }
    }
  });

  it('a sheet is measured against itself, not against the page under it', () => {
    const modal = box([0, 0, 0, 0], box([0, 0, 10, 10]), 'RN:ModalHostView');
    expect(isClipped(box([16, 300, 288, 24], box([0, 200, 320, 368], modal)), fits)).toBe(false);
  });

  it('a column is astray when it is too wide or not in the middle', () => {
    const tablet = box([0, 0, 800, 1280]);
    expect(isAstray(box([100, 0, 600, 900], tablet), 600)).toBe(false);
    expect(isAstray(box([0, 0, 600, 900], tablet), 600)).toBe(true);
    expect(isAstray(box([50, 0, 700, 900], tablet), 600)).toBe(true);
    expect(isAstray(box([0, 0, 320, 568], window), 600)).toBe(false);
  });

  it('a target is small when either side is under 48', () => {
    expect(isSmall(box([0, 0, 48, 48]), 48)).toBe(false);
    expect(isSmall(box([0, 0, 47.8, 48]), 48)).toBe(false);
    expect(isSmall(box([0, 0, 47, 300]), 48)).toBe(true);
    expect(isSmall(box([0, 0, 300, 47]), 48)).toBe(true);
  });
});
