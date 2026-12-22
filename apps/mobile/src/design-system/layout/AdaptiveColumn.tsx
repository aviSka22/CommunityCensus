import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { layout } from '../tokens';

/** The full width of a phone, and a centred column on anything wider than the column. */
export function AdaptiveColumn({ children, testID }: { children: ReactNode; testID?: string }) {
  return (
    <View style={styles.column} testID={testID}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  column: {
    width: '100%',
    maxWidth: layout.columnMax,
    alignSelf: 'center',
    paddingHorizontal: layout.screenEdge,
  },
});
