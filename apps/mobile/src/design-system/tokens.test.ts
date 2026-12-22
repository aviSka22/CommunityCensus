/** @jest-environment node */
import { readFileSync } from 'node:fs';
import path from 'node:path';

import {
  colors,
  fontFamily,
  layout,
  lineHeight,
  motion,
  scale,
  shape,
  size,
  space,
  type,
  type ColorJob,
} from './tokens';

const REPOSITORY = path.resolve(__dirname, '../../../..');
const design = readFileSync(
  path.join(REPOSITORY, 'docs/architecture/design-system.md'),
  'utf8',
).replaceAll(/\s+/g, ' ');

/** The numbers the document gives, read by the words around them. */
function numbers(sentence: RegExp): number[] {
  const found = sentence.exec(design);
  if (found === null) throw new Error(`design-system.md no longer says ${sentence.source}`);
  return found.slice(1).map(Number);
}

const JOBS: Readonly<Record<string, ColorJob>> = {
  Background: 'background',
  'Raised surface': 'surface',
  Text: 'text',
  'Secondary text': 'textSecondary',
  Border: 'border',
  'Brand and information': 'brand',
  Success: 'success',
  Waiting: 'waiting',
  Error: 'error',
  'The screen behind an open sheet, dimmed (nothing is written on it; S04)': 'dimmed',
};

describe('the values file equals the document', () => {
  it('has every colour of the table, and no other', () => {
    const rows = [...design.matchAll(/\| ([^|]+) \| `(#[0-9A-F]+)` \| `(#[0-9A-F]+)` \|/g)];
    const [light, dark] = [2, 3].map((column) =>
      Object.fromEntries(rows.map((row) => [JOBS[row[1] as string], row[column]])),
    );
    expect(light).toEqual(colors.light);
    expect(dark).toEqual(colors.dark);
  });

  it('has the type sizes, the line height and the two weights', () => {
    expect(
      numbers(
        /Title (\d+), heading (\d+), reading text (\d+), labels (\d+)\..*?Questions and answers are (\d+)\./,
      ),
    ).toEqual([
      type.title.size,
      type.heading.size,
      type.body.size,
      type.label.size,
      type.question.size,
    ]);
    expect(type.labelStrong.size).toBe(type.label.size);
    expect(numbers(/\*\*Line height\*\* ([\d.]+) or more/)).toEqual([lineHeight]);
    expect(Object.keys(fontFamily)).toEqual(['regular', 'semibold']);
  });

  it('has no text below the smallest size the document allows (PA-39)', () => {
    const [smallest] = numbers(/Nothing smaller than (\d+)\./);
    const below = Object.values(type).filter((role) => role.size < (smallest as number));
    expect(smallest).toBe(16);
    expect(below).toEqual([]);
    expect(type.question.size).toBe(18);
    expect(type.label.size).toBe(16);
  });

  it('has the text scales and their caps', () => {
    expect(
      numbers(
        /Normal \(([\d.]+)\), Large \(([\d.]+)\) or Extra large \(([\d.]+)\).*?total is capped at ([\d.]+)\. Tab and top-bar labels are capped at ([\d.]+) and wrap to two lines/,
      ),
    ).toEqual([scale.normal, scale.large, scale.extraLarge, scale.maxTotal, scale.maxBars]);
  });

  it('has the steps of space, and the two named gaps', () => {
    expect(
      numbers(
        /Spacing in steps of 4: (\d+), (\d+), (\d+), (\d+), (\d+), (\d+)\. Screen edge (\d+)\. Between questions (\d+)\./,
      ),
    ).toEqual([...Object.values(space), layout.screenEdge, layout.questionGap]);
  });

  it('has the sizes, the shape and the motion', () => {
    expect(
      numbers(
        /Touch targets at least (\d+) by (\d+) with (\d+) between them\. Choice rows (\d+) high/,
      ),
    ).toEqual([size.touchMin, size.touchMin, size.touchGap, size.choiceRow]);
    expect(numbers(/One outline icon family at (\d+),/)).toEqual([size.icon]);
    expect(numbers(/One corner radius, (\d+)\. Borders (\d+)\./)).toEqual([
      shape.radius,
      shape.border,
    ]);
    expect(numbers(/Motion at most (\d+) milliseconds/)).toEqual([motion.ms]);
  });

  it('has the smallest screen and the widest column', () => {
    expect(numbers(/smallest layout supported is (\d+) by (\d+)/)).toEqual([
      layout.minWidth,
      layout.minHeight,
    ]);
    expect(numbers(/centred column of at most (\d+)/)).toEqual([layout.columnMax]);
  });
});
