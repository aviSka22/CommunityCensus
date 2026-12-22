import { StyleSheet, View } from 'react-native';

import { AppPressable } from '@/design-system/base/AppPressable';
import { AppText } from '@/design-system/base/AppText';
import { Icon } from '@/design-system/base/Icon';
import { Screen } from '@/design-system/components/structure/Screen';
import { size, space } from '@/design-system/tokens';

import { nothing } from '../gallery/Example';

/**
 * One fault of each kind, so that the harness proves on every phone that the probe sees them:
 * a text that is cut, a target that is too small, and a word that is broken.
 */
export function PlantedFaults() {
  return (
    <Screen testID="planted">
      <View style={styles.cut}>
        <AppText words="gallery.long" />
      </View>
      <AppPressable name="common.close" onPress={nothing} style={styles.small}>
        <Icon name="close" />
      </AppPressable>
      <View style={styles.narrow}>
        <AppText words="glossary.announcement" role="title" />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  cut: { height: size.icon, overflow: 'hidden' },
  small: { minWidth: size.icon, minHeight: size.icon, width: size.icon, height: size.icon },
  narrow: { width: size.touchMin, marginTop: space.xl },
});
