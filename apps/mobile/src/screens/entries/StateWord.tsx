import { AppText } from '@/design-system/base/AppText';
import { StatusPill, type Status } from '@/design-system/components/feedback/StatusPill';
import type { TextKey } from '@/i18n';
import type { MemberWord, Word } from '@/services/entries';

/** `memberWord` chooses the word. Here it only gets its look. */
export const LOOK: Readonly<Record<Word, Status>> = {
  draft: 'draft',
  on_this_phone: 'onThisPhone',
  sending_now: 'onThisPhone',
  sent: 'sent',
  needs_attention: 'needsAttention',
};

/** What more there is to say of it than the word. */
export const moreOf = ({ word, withLeader }: MemberWord): TextKey | undefined =>
  word === 'sending_now'
    ? 'glossary.sending_now'
    : withLeader
      ? 'glossary.with_your_leader'
      : undefined;

/** The state of one household with its icon, and what more there is to say of it (section 6). */
export function StateWord(said: MemberWord) {
  const more = moreOf(said);
  return (
    <>
      <StatusPill status={LOOK[said.word]} />
      {more === undefined ? null : <AppText words={more} />}
    </>
  );
}
