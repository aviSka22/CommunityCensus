import { Image, StyleSheet, View } from 'react-native';

import { useSay } from '@/i18n';

import mark from '../../../../assets/images/icon.png';
import { AppText } from '../../base/AppText';
import { shape, size, space } from '../../tokens';

/**
 * The app's mark with its name, said as one. Both are placeholders until D17. The picture does not
 * grow with the text: on a small phone it would push the first question off the screen.
 */
export function AppMark() {
  const name = useSay()('app.name');
  return (
    <View
      accessible
      accessibilityRole="header"
      accessibilityLabel={name}
      style={styles.mark}
      testID="app-mark"
    >
      <Image source={mark} accessibilityLabel={name} style={styles.picture} />
      <AppText words="app.name" role="title" align="center" />
    </View>
  );
}

const SIDE = size.touchMin * 2;

const styles = StyleSheet.create({
  mark: { alignItems: 'center', gap: space.md },
  picture: { width: SIDE, height: SIDE, borderRadius: shape.radius },
});
