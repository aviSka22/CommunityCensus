import { StyleSheet, View, type PressableInstance } from 'react-native';

import { AppText } from '@/design-system/base/AppText';
import { useAppearance } from '@/design-system/theme/appearance';
import { shape, space } from '@/design-system/tokens';

/** Everything as it should be: no rule may complain. */
export function Example({ name, pressed }: { name: string; pressed: PressableInstance | null }) {
  const { color } = useAppearance();
  return (
    <View style={[styles.box, { borderColor: color.border }]} testID="example">
      <AppText words="common.back" />
      <AppText words={{ text: name }} testID={`${pressed === null}`} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: space.sm, marginTop: 0, borderWidth: shape.border, padding: space.md },
});
