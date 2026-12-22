import { Banner } from '@/design-system/components/feedback/Banner';
import { EmptyState } from '@/design-system/components/feedback/EmptyState';
import { Counter, Figure } from '@/design-system/components/feedback/figures';
import { LoadingShape } from '@/design-system/components/feedback/LoadingShape';
import { ShortNotice } from '@/design-system/components/feedback/ShortNotice';
import { STATUS, StatusPill, type Status } from '@/design-system/components/feedback/StatusPill';

import { Example, nothing } from '../Example';

const COUNTED_AT = new Date('2026-12-19T09:35:00Z');

export function FeedbackPage() {
  return (
    <>
      <Example name="StatusPill">
        {(Object.keys(STATUS) as Status[]).map((status) => (
          <StatusPill key={status} status={status} />
        ))}
      </Example>
      <Example name="Banner">
        <Banner kind="information" words="gallery.short" detail="gallery.long" />
        <Banner
          kind="waiting"
          words="state.too_old"
          action={{ words: 'state.update', onPress: nothing }}
        />
        <Banner kind="error" words="gallery.fix_mobile" />
        <Banner kind="success" words="gallery.saved" />
      </Example>
      <Example name="ShortNotice">
        <ShortNotice kind="success" words="gallery.saved" />
        <ShortNotice kind="error" words="gallery.name_missing" />
      </Example>
      <Example name="EmptyState">
        <EmptyState
          words="gallery.sample_empty"
          action={{ words: 'gallery.sample_action', onPress: nothing }}
        />
      </Example>
      <Example name="LoadingShape">
        <LoadingShape rows={2} />
      </Example>
      <Example name="Counter">
        <Counter value={42} label="gallery.families_added" />
      </Example>
      <Example name="Figure">
        <Figure value={1234567} label="gallery.families_counted" at={COUNTED_AT} />
        <Figure value={null} label="gallery.families_counted" at={null} />
      </Example>
    </>
  );
}
