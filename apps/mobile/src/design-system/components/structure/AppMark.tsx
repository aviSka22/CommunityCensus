import { Image, StyleSheet, View } from 'react-native';

import { useSay } from '@/i18n';

import mark from '../../../../assets/images/icon.png';
import { AppText } from '../../base/AppText';
import { useAppearance } from '../../theme/appearance';
import { shape, size, space } from '../../tokens';

/** The app's mark with its name, said as one. Both are placeholders until D17. */
export function AppMark() {
  const { textScale } = useAppearance();
  const name = useSay()('app.name');
  const side = size.touchMin * 2 * textScale.page;
  return (
    <View accessible accessibilityRole="header" accessibilityLabel={name} style={styles.mark}>
      <Image
        source={mark}
        accessibilityLabel={name}
        style={{ width: side, height: side, borderRadius: shape.radius }}
      />
      <AppText words="app.name" role="title" align="center" />
    </View>
  );
}

const styles = StyleSheet.create({ mark: { alignItems: 'center', gap: space.md } });
