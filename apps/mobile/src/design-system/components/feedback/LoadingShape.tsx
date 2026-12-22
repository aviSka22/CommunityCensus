import { StyleSheet, View } from 'react-native';

import { useSay } from '@/i18n';

import { useAppearance } from '../../theme/appearance';
import { shape, size, space } from '../../tokens';

/** The shape of the rows that are on their way. It stands still: no shimmer. */
export function LoadingShape({ rows = 3 }: { rows?: number }) {
  const { color } = useAppearance();
  const say = useSay();
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={say('state.loading')}
      style={styles.shape}
    >
      {Array.from({ length: rows }, (_, at) => (
        <View
          key={at}
          style={[styles.row, { backgroundColor: color.surface, borderColor: color.border }]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  shape: { gap: space.md },
  row: { height: size.choiceRow, borderWidth: shape.border, borderRadius: shape.radius },
});
