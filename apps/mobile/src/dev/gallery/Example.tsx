import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/design-system/base/AppText';
import { space } from '@/design-system/tokens';

/** One component of the gallery under its name in the code. The name is not translated. */
export function Example({ name, children }: { name: string; children: ReactNode }) {
  return (
    <View style={styles.example} testID={`example-${name}`}>
      <AppText words={{ text: name }} role="label" tone="textSecondary" />
      {children}
    </View>
  );
}

/** Keeps a value for a component whose value belongs to the screen. */
export function Kept<Value>({
  first,
  children,
}: {
  first: Value;
  children: (value: Value, keep: (value: Value) => void) => ReactNode;
}) {
  const [value, setValue] = useState(first);
  return children(value, (next) => setValue(() => next));
}

export const nothing = () => undefined;

const styles = StyleSheet.create({ example: { gap: space.sm, paddingBottom: space.xl } });
