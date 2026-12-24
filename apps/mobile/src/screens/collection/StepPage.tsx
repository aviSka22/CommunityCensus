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

import { useLocation } from './LocationStatus';

/** What a page is given: what stands, and what the member can do there. */
export interface PageProps<Act extends keyof Collection> {
  readonly form: CollectionState;
  readonly flow: Pick<Collection, Act | 'back' | 'tryAgain'>;
  readonly offline: boolean;
}

/** What is done before a page of the form stands, or after it. */
type NotOfAStep =
  | ('state' | 'subscribe' | 'timing' | 'lowSpace' | 'followMember' | 'inFront')
  | ('start' | 'askLocation' | 'startNew' | 'resume' | 'discard' | 'decline' | 'close')
  | ('passDuplicate' | 'discardDuplicate');
/** Every page of the form is given the same. */
export type StepProps = PageProps<Exclude<keyof Collection, NotOfAStep>>;

/** What went wrong, and what was kept safe. */
const TROUBLE: Readonly<Record<Trouble['at'], readonly [what: Words, keptSafe: Words]>> = {
  start: ['meeting.not_started', 'meeting.not_started_safe'],
  drafts: ['drafts.unread', 'drafts.unread_safe'],
  discard: ['drafts.not_discarded', 'drafts.not_discarded_safe'],
  answer: ['household.not_kept', 'household.not_kept_safe'],
  decline: ['declined.not_noted', 'declined.not_noted_safe'],
  save: ['review.not_saved', 'review.not_saved_safe'],
};
/** Before the notice there are hardly any earlier answers that could be safe. */
const ON_THE_NOTICE = ['consent.not_kept', 'consent.not_kept_safe'] as const;
const FULL: Readonly<Record<Trouble['at'], Words>> = {
  start: 'space.full_nothing_lost',
  drafts: 'space.full_nothing_lost',
  discard: 'space.full_nothing_changed',
  answer: 'space.full_earlier',
  decline: 'space.full_nothing_changed',
  save: 'space.full_draft',
};

function errorOf(
  { at, isFull }: Trouble,
  page: CollectionState['page'],
): Pick<ErrorStateProps, 'what' | 'keptSafe'> {
  if (isFull) return { what: 'space.full', keptSafe: FULL[at] };
  const [what, keptSafe] = at === 'answer' && page === 'consent' ? ON_THE_NOTICE : TROUBLE[at];
  return { what, keptSafe };
}

/** What stands where a village is asked for, while the list of places cannot be opened. */
const UNREAD = { what: 'place.not_opened', keptSafe: 'place.not_opened_safe' } as const;
/** The same for a family that said No. Nothing of it is kept, so no answers are safe. */
const UNREAD_AFTER_NO = { ...UNREAD, keptSafe: 'declined.not_noted_safe' } as const;

/** What stands around every page: the way back, and what loads or went wrong. */
export function aroundStep(
  { form: { stage, page, trouble, isPlaceUnread }, flow, offline }: PageProps<never>,
  title: Words = 'home.add',
): Pick<ScreenStatesProps, 'state' | 'error' | 'offline' | 'top'> {
  const isDeclining = stage === 'declining';
  const isUnread = isPlaceUnread && (isDeclining || (stage === 'form' && page === 'place'));
  const unread = isDeclining ? UNREAD_AFTER_NO : UNREAD;
  const error = trouble !== null ? errorOf(trouble, page) : isUnread ? unread : null;
  return {
    state: error !== null ? 'error' : stage === 'opening' ? 'loading' : 'ready',
    error: error === null ? undefined : { ...error, onRetry: () => void flow.tryAgain() },
    offline,
    top: <TopBar title={title} onBack={flow.back} />,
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

export interface StepPageProps extends StepProps, Pick<ScreenStatesProps, 'loadingRows'> {
  readonly title: Words;
  readonly children: ReactNode;
}

/** The frame of a page that asks no question of the form itself. Next is never switched off. */
export function StepPage({ title, loadingRows, children, ...props }: StepPageProps) {
  const { form, flow } = props;
  const around = aroundStep(props);
  const { onHelp, sheet } = useHelp();
  const location = useLocation(props);
  const next = (
    <MainButton words={nextWords(form)} onPress={() => void flow.next()} testID="next" />
  );
  return (
    <>
      <ScreenStates
        {...around}
        loadingRows={loadingRows}
        action={around.state === 'error' ? undefined : next}
        testID={`step-${form.page}`}
      >
        <StepHeader
          step={stepNumber(form.page)}
          of={STEPS.length}
          title={title}
          onHelp={onHelp}
          status={location.line}
        />
        {children}
      </ScreenStates>
      {sheet}
      {location.sheet}
    </>
  );
}
