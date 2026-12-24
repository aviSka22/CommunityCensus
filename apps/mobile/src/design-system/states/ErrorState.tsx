import { StyleSheet, View } from 'react-native';

import type { Words } from '@/i18n';

import { AppText } from '../base/AppText';
import { Icon } from '../base/Icon';
import { MainButton } from '../components/actions/buttons';
import { space } from '../tokens';

export interface ErrorStateProps {
  /** What went wrong, in plain words. */
  readonly what: Words;
  /** What was kept safe. It is always said. */
  readonly keptSafe?: Words;
  readonly onRetry: () => void;
  /** The words of the button, where nothing is tried again and it leads on instead. */
  readonly leadsOn?: Words;
  /** It is being tried again. */
  readonly busy?: boolean;
}

export function ErrorState({
  what,
  keptSafe = 'state.kept_safe',
  onRetry,
  leadsOn,
  busy = false,
}: ErrorStateProps) {
  return (
    <View style={styles.error} testID="state-error">
      <Icon name="error" tone="error" />
      <AppText words={what} role="heading" align="center" live="assertive" />
      <AppText words={keptSafe} align="center" />
      <View style={styles.action}>
        <MainButton
          words={leadsOn ?? 'common.try_again'}
          icon={leadsOn === undefined ? 'retry' : undefined}
          busy={busy}
          onPress={onRetry}
          testID="retry"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  error: { alignItems: 'center', gap: space.lg, paddingVertical: space.xxl },
  action: { alignSelf: 'stretch' },
});
