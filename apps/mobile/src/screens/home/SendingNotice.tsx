import type { Href } from 'expo-router';

import { Banner } from '@/design-system/components/feedback/Banner';
import type { WhyNotSent } from '@/services/sending/why';

export interface SendingNoticeProps {
  readonly why: WhyNotSent | null;
  readonly onOpen: (page: Href) => void;
}

/** On Home: what the member has to do before anything can be sent. Every other reason is on Sync details. */
export function SendingNotice({ why, onOpen }: SendingNoticeProps) {
  if (why === 'sign_in') {
    return (
      <Banner
        kind="waiting"
        words="home.sync.sign_in"
        action={{ words: 'entry.sign_in_again', onPress: () => onOpen('/mobile') }}
        testID="sign-in-to-send"
      />
    );
  }
  if (why === 'check_date') {
    return (
      <Banner
        kind="error"
        words="home.sync.check_date"
        detail="home.sync.failed_safe"
        testID="check-date"
      />
    );
  }
  return null;
}
