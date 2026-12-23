import { StyleSheet, View } from 'react-native';

import { AppText } from '@/design-system/base/AppText';
import { Icon } from '@/design-system/base/Icon';
import { Banner } from '@/design-system/components/feedback/Banner';
import { STATUS, type Status } from '@/design-system/components/feedback/StatusPill';
import { space } from '@/design-system/tokens';
import type { Words } from '@/i18n';
import type { Progress } from '@/services/sending';

export interface SyncStatusProps {
  /** Households that are not yet at the server. */
  readonly waiting: number;
  readonly progress: Progress;
  readonly offline: boolean;
  readonly onSync: () => void;
  readonly onSignInAgain: () => void;
}

/**
 * The one line on how the sending goes. A household that its leader is to look at counts as sent,
 * because it asks nothing of the collector (PA-34).
 */
export function SyncStatus(props: SyncStatusProps) {
  const { waiting, progress, offline, onSync, onSignInAgain } = props;
  if (progress.isSending) return <Line status="onThisPhone" words="glossary.sending_now" />;
  if (waiting === 0) return <Line status="sent" words="home.sync.all_sent" />;
  if (progress.stopped === 'sign_in_needed') {
    return (
      <Banner
        kind="waiting"
        words="home.sync.sign_in"
        action={{ words: 'entry.sign_in_again', onPress: onSignInAgain }}
        testID="sync-status"
      />
    );
  }
  // With no network the strip says why, and there is nothing to try.
  if (progress.stopped !== null && !offline) {
    const isDate = progress.stopped === 'certificate_date';
    return (
      <Banner
        kind="error"
        words={isDate ? 'home.sync.check_date' : 'home.sync.failed'}
        detail="home.sync.failed_safe"
        action={{ words: 'common.try_again', onPress: onSync }}
        testID="sync-status"
      />
    );
  }
  return <Line status="onThisPhone" words={{ key: 'home.sync.not_sent', count: waiting }} />;
}

function Line({ status, words }: { status: Status; words: Words }) {
  const { icon, tone } = STATUS[status];
  return (
    <View style={styles.line} testID="sync-status">
      <Icon name={icon} tone={tone} />
      <AppText words={words} live="polite" />
    </View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
});
