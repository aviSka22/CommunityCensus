import { useState, type ReactNode } from 'react';

import { AppText } from '@/design-system/base/AppText';
import { MainButton } from '@/design-system/components/actions/buttons';
import { BottomSheet } from '@/design-system/components/structure/BottomSheet';
import { StepHeader } from '@/design-system/components/structure/StepHeader';
import { TopBar } from '@/design-system/components/structure/TopBar';
import type { ErrorStateProps } from '@/design-system/states/ErrorState';
import { ScreenStates, type ScreenStatesProps } from '@/design-system/states/ScreenStates';
import type { Words } from '@/i18n';
import {
  stepNumber,
  type Collection,
  type CollectionState,
  type Trouble,
} from '@/services/collection';
import { STEPS } from '@/services/form-engine';

/** What is done before a page of the form stands, or after it. */
type NotOfAPage =
  | ('state' | 'subscribe' | 'timing' | 'lowSpace' | 'followMember')
  | ('start' | 'startNew' | 'resume' | 'discard' | 'decline' | 'close');

/** What every page of the form is given: what stands, and what the member can do. */
export interface StepProps {
  readonly form: CollectionState;
  readonly flow: Omit<Collection, NotOfAPage>;
  readonly offline: boolean;
}

/** What went wrong, and what was kept safe. */
const TROUBLE: Readonly<Record<Trouble['at'], readonly [what: Words, keptSafe: Words]>> = {
  start: ['meeting.not_started', 'meeting.not_started_safe'],
  drafts: ['drafts.unread', 'drafts.unread_safe'],
  discard: ['drafts.not_discarded', 'drafts.not_discarded_safe'],
  answer: ['household.not_kept', 'household.not_kept_safe'],
  decline: ['declined.not_noted', 'declined.not_noted_safe'],
  save: ['review.not_saved', 'review.not_saved_safe'],
};
const FULL: Readonly<Record<Trouble['at'], Words>> = {
  start: 'space.full_nothing_lost',
  drafts: 'space.full_nothing_lost',
  discard: 'drafts.not_discarded_safe',
  answer: 'space.full_earlier',
  decline: 'declined.not_noted_safe',
  save: 'space.full_draft',
};

function errorOf({ at, isFull }: Trouble): Pick<ErrorStateProps, 'what' | 'keptSafe'> {
  const [what, keptSafe] = TROUBLE[at];
  return isFull ? { what: 'space.full', keptSafe: FULL[at] } : { what, keptSafe };
}

/** What stands around every page: the way back, and what loads or went wrong. */
export function aroundStep({
  form: { stage, trouble },
  flow,
  offline,
}: StepProps): Pick<ScreenStatesProps, 'state' | 'error' | 'offline' | 'top'> {
  return {
    state: trouble !== null ? 'error' : stage === 'opening' ? 'loading' : 'ready',
    error:
      trouble === null ? undefined : { ...errorOf(trouble), onRetry: () => void flow.tryAgain() },
    offline,
    top: <TopBar title="home.add" onBack={flow.back} />,
  };
}

/** The main button of a page. One that was opened from Review leads back to it. */
export const nextWords = ({ isChanging }: CollectionState): Words =>
  isChanging ? 'review.back' : 'common.next';

/** The help "?" beside the header. S50 writes what it opens; one line stands there until then. */
export function useHelp() {
  const [open, setOpen] = useState(false);
  return {
    onHelp: () => setOpen(true),
    sheet: (
      <BottomSheet open={open} title="common.help" onClose={() => setOpen(false)} testID="help">
        <AppText words="household.help" />
      </BottomSheet>
    ),
  };
}

export interface StepPageProps extends StepProps {
  readonly title: Words;
  readonly children: ReactNode;
}

/** The frame of a page that asks no question of the form itself. Next is never switched off. */
export function StepPage({ title, children, ...props }: StepPageProps) {
  const { form, flow } = props;
  const around = aroundStep(props);
  const { onHelp, sheet } = useHelp();
  const next = (
    <MainButton words={nextWords(form)} onPress={() => void flow.next()} testID="next" />
  );
  return (
    <>
      <ScreenStates
        {...around}
        action={around.state === 'error' ? undefined : next}
        testID={`step-${form.page}`}
      >
        <StepHeader step={stepNumber(form.page)} of={STEPS.length} title={title} onHelp={onHelp} />
        {children}
      </ScreenStates>
      {sheet}
    </>
  );
}
