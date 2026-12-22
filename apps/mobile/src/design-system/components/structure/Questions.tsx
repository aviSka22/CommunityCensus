import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { layout } from '../../tokens';

/** Questions under each other, far enough apart that each keeps its own words and answers. */
export function Questions({ children }: { children: ReactNode }) {
  return <View style={styles.questions}>{children}</View>;
}

const styles = StyleSheet.create({ questions: { gap: layout.questionGap } });
