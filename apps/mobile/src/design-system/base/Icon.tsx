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
      testID={`icon-${name}`}
    >
      <Path d={iconPaths[name]} fill={color[tone]} />
    </Svg>
  );
}
