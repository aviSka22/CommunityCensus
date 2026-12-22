import { useContext, useEffect, useId, useRef, type ReactNode } from 'react';
import { StyleSheet, View, type ViewInstance } from 'react-native';

import { MeasureContext } from '../base/measure';
import { layout } from '../tokens';

/** The full width of a phone, and a centred column on anything wider than the column. */
export function AdaptiveColumn({ children, testID }: { children: ReactNode; testID?: string }) {
  const element = useRef<ViewInstance>(null);
  const id = useId();
  const measure = useContext(MeasureContext);
  useEffect(() => () => measure?.gone(id), [measure, id]);
  return (
    <View
      ref={element}
      style={styles.column}
      testID={testID}
      onLayout={
        measure === null
          ? undefined
          : () => {
              if (element.current !== null) measure.column(id, element.current);
            }
      }
    >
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
