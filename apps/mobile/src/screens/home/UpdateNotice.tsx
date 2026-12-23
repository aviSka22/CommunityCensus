import { Banner } from '@/design-system/components/feedback/Banner';
import { useFormat } from '@/i18n';
import type { UpdateStatus } from '@/services/update-status';

export interface UpdateNoticeProps {
  readonly status: UpdateStatus;
  readonly onUpdate: () => void;
}

/**
 * On Home: the day from which the app is too old for new households stays until the app is updated.
 * That there is a newer one goes when the member has gone past it. Once the day has come, the frame
 * of the page says that the app is too old.
 */
export function UpdateNotice({ status, onUpdate }: UpdateNoticeProps) {
  const format = useFormat();
  const action = { words: 'state.update', onPress: onUpdate } as const;
  if (status.kind === 'required' && !status.isStopped) {
    const date = format.calendarDate(status.stopsOn);
    return (
      <Banner
        kind="waiting"
        words={{ key: 'update.by_date', values: { date } }}
        detail="update.after_date"
        action={action}
        testID="update-by-date"
      />
    );
  }
  if (status.kind === 'available' && status.isNew) {
    return (
      <Banner kind="information" words="update.available" action={action} testID="newer-version" />
    );
  }
  return null;
}
