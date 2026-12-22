import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '../base/AppText';
import { LoadingShape } from '../components/feedback/LoadingShape';
import { space } from '../tokens';

export const SLOW_AFTER_MS = 5000;

/** A shape of what is coming, and a sentence when it takes longer than 5 seconds. */
export function LoadingState({ rows }: { rows?: number }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);
  return (
    <View style={styles.loading} testID="state-loading">
      {slow ? <AppText words="state.loading_slow" live="polite" /> : null}
      <LoadingShape rows={rows} />
    </View>
  );
}

const styles = StyleSheet.create({ loading: { gap: space.lg } });
