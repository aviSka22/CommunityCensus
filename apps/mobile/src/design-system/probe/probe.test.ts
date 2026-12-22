/** @jest-environment node */
import { clippedBy, isAstray, isSmall, textSize, type Drawn } from './boxes';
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

describe('what a text needs', () => {
  const line = (text: string, width: number) => ({ text, width, height: 48 });

  it('is the place of its letters, not of the space at which a line was broken', () => {
    const lines = [line('Does the family agree ', 382.9), line('to be counted?', 240)];
    expect(textSize(lines, 36)).toEqual({ width: expect.closeTo(372.5, 1), height: 96 });
    expect(textSize([line('one', 60), line('', 0)], 36)).toEqual({ width: 60, height: 96 });
    expect(textSize([], 36)).toEqual({ width: 0, height: 0 });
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
  const fits = { width: 100, height: 24 };

  it('a text inside everything around it is not clipped', () => {
    expect(isClipped(box([16, 16, 288, 24], window), fits)).toBe(false);
  });

  it('a text larger than its own box is clipped', () => {
    expect(isClipped(box([16, 16, 288, 24], window), { width: 100, height: 48 })).toBe(true);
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

  it('says by how much, and what cuts it', () => {
    expect(clippedBy(box([16, 16, 80, 24], window), fits)).toBe(
      'needs 100.0x24.0 wide 16.0,16.0,96.0,40.0',
    );
    expect(clippedBy(box([16, 16, 100, 20], window), fits)).toContain('high');
    expect(clippedBy(box([260, 0, 100, 24], window), fits)).toBe(
      'out 260.0,0.0,360.0,24.0 RN:View 0.0,0.0,320.0,568.0',
    );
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
