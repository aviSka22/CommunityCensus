import { StyleSheet, View } from 'react-native';

import type { Words } from '@/i18n';

import { AppText } from '../base/AppText';
import { Icon } from '../base/Icon';
import { AdaptiveColumn } from '../layout/AdaptiveColumn';
import { useAppearance } from '../theme/appearance';
import { space } from '../tokens';

/** Quiet on purpose: working with no network is ordinary here. */
export function OfflineStrip({ words = 'state.offline' }: { words?: Words }) {
  const { color } = useAppearance();
  return (
    <View style={{ backgroundColor: color.surface }} testID="state-offline">
      <AdaptiveColumn>
        <View style={styles.strip}>
          <Icon name="noNetwork" tone="textSecondary" />
          <AppText words={words} tone="textSecondary" live="polite" />
        </View>
      </AdaptiveColumn>
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: space.sm },
});
