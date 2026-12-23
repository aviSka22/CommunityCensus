import { AppText } from '@/design-system/base/AppText';
import { StatusPill, type Status } from '@/design-system/components/feedback/StatusPill';
import type { MemberWord, Word } from '@/services/entries';

/** `memberWord` chooses the word. Here it only gets its look. */
const LOOK: Readonly<Record<Word, Status>> = {
  draft: 'draft',
  on_this_phone: 'onThisPhone',
  sending_now: 'onThisPhone',
  sent: 'sent',
  needs_attention: 'needsAttention',
};

/** The state of one household with its icon, and what more there is to say of it (section 6). */
export function StateWord({ word, withLeader }: MemberWord) {
  return (
    <>
      <StatusPill status={LOOK[word]} />
      {word === 'sending_now' ? <AppText words="glossary.sending_now" /> : null}
      {withLeader ? <AppText words="glossary.with_your_leader" /> : null}
    </>
  );
}
