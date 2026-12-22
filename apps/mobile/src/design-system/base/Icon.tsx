import { StyleSheet } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { ICON_VIEW_BOX, iconPaths, type IconName } from '../icons/paths';
import { useAppearance } from '../theme/appearance';
import { size, type TextTone } from '../tokens';

export interface IconProps {
  readonly name: IconName;
  readonly tone?: TextTone | 'background';
}

/** Always beside a word, so a screen reader passes over it. */
export function Icon({ name, tone = 'text' }: IconProps) {
  const { color } = useAppearance();
  return (
    <Svg
      width={size.icon}
      height={size.icon}
      viewBox={ICON_VIEW_BOX}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.icon}
      testID={`icon-${name}`}
    >
      <Path d={iconPaths[name]} fill={color[tone]} />
    </Svg>
  );
}

// A long text beside it must not press it together.
const styles = StyleSheet.create({ icon: { flexShrink: 0 } });
