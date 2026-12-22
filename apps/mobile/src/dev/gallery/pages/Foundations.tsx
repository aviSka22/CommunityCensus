import { StyleSheet, View } from 'react-native';

import { AppText } from '@/design-system/base/AppText';
import { Icon } from '@/design-system/base/Icon';
import { measurePairs } from '@/design-system/contrast';
import { iconPaths, type IconName } from '@/design-system/icons/paths';
import { useAppearance } from '@/design-system/theme/appearance';
import { shape, size, space, type, type ColorJob, type TextRole } from '@/design-system/tokens';

/** Down, so that a pair is never shown as better than it is. */
const shownRatio = (ratio: number) => (Math.floor(ratio * 100) / 100).toFixed(2);

export function FoundationsPage() {
  const { color, theme } = useAppearance();
  const pairs = measurePairs().filter((pair) => pair.theme === theme);
  return (
    <View style={styles.page}>
      <AppText words="gallery.conjuncts" role="heading" header />
      <View style={[styles.card, { borderColor: color.border }]} testID="conjunct-card">
        <AppText words="gallery.conjunct_words" role="title" />
        <AppText words="gallery.conjunct_words" role="question" />
        <AppText words="gallery.conjunct_words" />
        <AppText words="gallery.conjunct_words" role="labelStrong" />
      </View>

      <AppText words="gallery.sizes" role="heading" header />
      {(Object.keys(type) as TextRole[]).map((role) => (
        <View key={role}>
          <AppText words={{ text: `${role} ${type[role].size}` }} tone="textSecondary" />
          <AppText words="gallery.where" role={role} />
        </View>
      ))}

      <AppText words="gallery.colours" role="heading" header />
      {pairs.map(({ front, back, ratio }) => (
        <View key={`${front}-${back}`} style={styles.pair}>
          <View
            style={[
              styles.swatch,
              { backgroundColor: color[back as ColorJob], borderColor: color.border },
            ]}
          >
            <View style={[styles.spot, { backgroundColor: color[front as ColorJob] }]} />
          </View>
          <AppText words={{ text: `${front} / ${back}: ${shownRatio(ratio)}` }} />
        </View>
      ))}

      <AppText words="gallery.spacing" role="heading" header />
      {Object.entries(space).map(([name, gap]) => (
        <View key={name} style={styles.pair}>
          <View style={[styles.spot, { width: gap, backgroundColor: color.brand }]} />
          <AppText words={{ text: `${name} ${gap}` }} />
        </View>
      ))}

      <AppText words="gallery.icons" role="heading" header />
      <View style={styles.icons}>
        {(Object.keys(iconPaths) as IconName[]).map((name) => (
          <View key={name} style={styles.pair}>
            <Icon name={name} />
            <AppText words={{ text: name }} />
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { gap: space.md },
  card: { padding: space.md, borderWidth: shape.border, borderRadius: shape.radius },
  pair: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  swatch: {
    width: size.touchMin,
    height: size.touchMin,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: shape.border,
  },
  spot: { width: size.icon, height: size.icon },
  icons: { gap: space.xs },
});
