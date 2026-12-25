import type { Status } from '@/design-system/components/feedback/StatusPill';
import type { Words } from '@/i18n';

/** How the sending goes, in one line. A household that its leader looks at counts as sent (PA-34). */
export function lineOf(
  waiting: number,
  isSending: boolean,
): { readonly status: Status; readonly title: Words } {
  if (isSending) return { status: 'onThisPhone', title: 'glossary.sending_now' };
  if (waiting === 0) return { status: 'sent', title: 'home.sync.all_sent' };
  return { status: 'onThisPhone', title: { key: 'home.sync.not_sent', count: waiting } };
}
