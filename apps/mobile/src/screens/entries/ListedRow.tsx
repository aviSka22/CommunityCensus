import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { space } from '@/design-system/tokens';

/** One row of My entries, with the gap to the next. */
export const ListedRow = ({ children }: { readonly children: ReactNode }) => (
  <View style={styles.row}>{children}</View>
);

const styles = StyleSheet.create({ row: { paddingBottom: space.md } });
