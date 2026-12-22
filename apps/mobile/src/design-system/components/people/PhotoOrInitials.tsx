import { Image, StyleSheet, View } from 'react-native';

import { useSay } from '@/i18n';

import { AppText } from '../../base/AppText';
import { useAppearance } from '../../theme/appearance';
import { shape, size, space } from '../../tokens';
import { initialsOf } from './initials';

export interface PhotoOrInitialsProps {
  readonly name: string;
  /** The address of the member's own profile photo. There are no photos of families. */
  readonly photo?: string;
}

/** The box grows with the text size, so that the initials always fit. */
export function PhotoOrInitials({ name, photo }: PhotoOrInitialsProps) {
  const { color, textScale } = useAppearance();
  const say = useSay();
  const side = (size.touchMin + space.lg) * textScale.page;
  const box = { width: side, height: side, borderRadius: shape.radius };
  const spoken = say({ key: 'people.photo_of', values: { name } });
  if (photo !== undefined) {
    return (
      <Image
        source={{ uri: photo }}
        accessibilityRole="image"
        accessibilityLabel={spoken}
        style={box}
      />
    );
  }
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={name}
      style={[styles.initials, box, { backgroundColor: color.surface, borderColor: color.border }]}
    >
      <AppText words={{ text: initialsOf(name) }} role="heading" tone="brand" align="center" />
    </View>
  );
}

const styles = StyleSheet.create({
  initials: { justifyContent: 'center', borderWidth: shape.border },
});
