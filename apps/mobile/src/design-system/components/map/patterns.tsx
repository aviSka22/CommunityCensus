import { Circle, Path, Pattern, Rect } from 'react-native-svg';

import type { Palette, Fill } from '../../tokens';

/**
 * Six patterns that differ without any colour. A class of the map is one pattern and one colour
 * job; S36 gives the classes.
 */
export const PATTERNS = ['plain', 'filled', 'lines', 'counterLines', 'crossed', 'dots'] as const;
export type PatternName = (typeof PATTERNS)[number];

export interface AreaMark {
  readonly pattern: PatternName;
  readonly tone: Fill;
}

export const markId = ({ pattern, tone }: AreaMark) => `${pattern}-${tone}`;

/** The side of one tile. It is laid out in units of the drawing, so the caller gives its scale. */
const TILE = 8;
const LINES: Readonly<Record<Exclude<PatternName, 'plain' | 'filled' | 'dots'>, string>> = {
  lines: 'M-2 2 2 -2 M0 8 8 0 M6 10 10 6',
  counterLines: 'M-2 6 2 10 M0 0 8 8 M6 -2 10 2',
  crossed: 'M4 0V8 M0 4H8',
};

export interface AreaPatternProps {
  readonly mark: AreaMark;
  readonly color: Palette;
  /** How many units of the drawing make one point on the screen. */
  readonly unit: number;
}

export function AreaPattern({ mark, color, unit }: AreaPatternProps) {
  const { pattern, tone } = mark;
  const side = TILE * unit;
  return (
    <Pattern
      id={markId(mark)}
      patternUnits="userSpaceOnUse"
      width={side}
      height={side}
      viewBox={`0 0 ${TILE} ${TILE}`}
    >
      <Rect
        width={TILE}
        height={TILE}
        fill={pattern === 'filled' ? color[tone] : color.background}
      />
      {pattern === 'dots' ? <Circle cx={4} cy={4} r={2} fill={color[tone]} /> : null}
      {pattern === 'plain' || pattern === 'filled' || pattern === 'dots' ? null : (
        <Path d={LINES[pattern]} stroke={color[tone]} strokeWidth={2} />
      )}
    </Pattern>
  );
}
