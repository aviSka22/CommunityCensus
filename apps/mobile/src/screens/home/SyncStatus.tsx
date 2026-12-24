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
  // Said also where all are sent: until then the server holds them for a new sign-in (PA-34).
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
  if (waiting === 0) return <Line status="sent" words="home.sync.all_sent" />;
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

/** Households that the server has refused again and again. They wait, and go on being tried. */
export const Attention = ({ count }: { readonly count: number }) => (
  <Line status="needsAttention" words={{ key: 'home.attention', count }} testID="home-attention" />
);

interface LineProps {
  readonly status: Status;
  readonly words: Words;
  readonly testID?: string;
}

function Line({ status, words, testID = 'sync-status' }: LineProps) {
  const { icon, tone } = STATUS[status];
  return (
    <View style={styles.line} testID={testID}>
      <Icon name={icon} tone={tone} />
      <AppText words={words} live="polite" />
    </View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
});
