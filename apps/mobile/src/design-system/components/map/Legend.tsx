import { StyleSheet, View } from 'react-native';
import Svg, { Defs, Rect } from 'react-native-svg';

import type { Words } from '@/i18n';

import { AppText } from '../../base/AppText';
import { useAppearance } from '../../theme/appearance';
import { shape, size, space } from '../../tokens';
import { AreaPattern, markId, type AreaMark } from './patterns';

export interface LegendProps {
  readonly items: readonly { readonly mark: AreaMark; readonly words: Words }[];
}

export function Legend({ items }: LegendProps) {
  const { color } = useAppearance();
  return (
    <View style={styles.legend}>
      {items.map(({ mark, words }) => (
        <View key={markId(mark)} style={styles.item}>
          <Svg width={size.icon} height={size.icon}>
            <Defs>
              <AreaPattern mark={mark} color={color} unit={1} />
            </Defs>
            <Rect
              width={size.icon}
              height={size.icon}
              fill={`url(#${markId(mark)})`}
              stroke={color.border}
              strokeWidth={2 * shape.border}
            />
          </Svg>
          <AppText words={words} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  legend: { gap: space.sm },
  item: { flexDirection: 'row', alignItems: 'center', gap: space.md },
});
