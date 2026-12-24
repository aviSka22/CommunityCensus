import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useAppearance } from '../../theme/appearance';
import { shape, space } from '../../tokens';

/** A raised surface that holds things that belong together. */
export function Card({ children, testID }: { children: ReactNode; testID?: string }) {
  const { color } = useAppearance();
  return (
    <View
      // Without it what the card holds stands beside it on a phone, and not in it.
      collapsable={false}
      testID={testID}
      style={[styles.card, { backgroundColor: color.surface, borderColor: color.border }]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: space.lg,
    gap: space.sm,
    borderWidth: shape.border,
    borderRadius: shape.radius,
  },
});
