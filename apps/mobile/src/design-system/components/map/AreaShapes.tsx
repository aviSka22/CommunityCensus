import { StyleSheet, View } from 'react-native';
import Svg, { Defs, Path } from 'react-native-svg';

import { useSay, type Words } from '@/i18n';

import { useAppearance } from '../../theme/appearance';
import { shape, space } from '../../tokens';
import { AreaPattern, markId, type AreaMark } from './patterns';

export interface AreaShape {
  readonly id: string;
  /** One path that holds every part of the area. */
  readonly path: string;
  readonly mark: AreaMark;
}

export interface AreaShapesProps {
  /** What the drawing shows. The screen has a list beside it with the same areas in words. */
  readonly name: Words;
  readonly areas: readonly AreaShape[];
  /** The size of the drawing in its own units. */
  readonly width: number;
  readonly height: number;
  readonly selected?: string;
  readonly onSelect: (id: string) => void;
}

/** The unit of the drawing at the narrowest screen: patterns stay readable, never too fine. */
const DRAWN_AT_LEAST = 288;

/**
 * District or taluk shapes. A screen reader gets the name only, because a shape cannot be found
 * by ear: the list beside it is the way in, and does the same.
 */
export function AreaShapes({ name, areas, width, height, selected, onSelect }: AreaShapesProps) {
  const { color } = useAppearance();
  const say = useSay();
  const unit = width / DRAWN_AT_LEAST;
  const marks = [...new Map(areas.map(({ mark }) => [markId(mark), mark])).values()];
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={say(name)}
      style={{ aspectRatio: width / height }}
    >
      <Svg
        width="100%"
        height="100%"
        viewBox={`0 0 ${width} ${height}`}
        style={StyleSheet.absoluteFill}
      >
        <Defs>
          {marks.map((mark) => (
            <AreaPattern key={markId(mark)} mark={mark} color={color} unit={unit} />
          ))}
        </Defs>
        {areas.map(({ id, path, mark }) => (
          <Path
            key={id}
            testID={`area-${id}`}
            d={path}
            fill={`url(#${markId(mark)})`}
            stroke={id === selected ? color.text : color.border}
            strokeWidth={(id === selected ? space.xs : shape.border) * unit}
            onPress={() => onSelect(id)}
          />
        ))}
      </Svg>
    </View>
  );
}
