import type { ReactNode } from 'react';

import { MainButton } from '@/design-system/components/actions/buttons';
import { StepHeader } from '@/design-system/components/structure/StepHeader';
import { TopBar } from '@/design-system/components/structure/TopBar';
import type { ErrorStateProps } from '@/design-system/states/ErrorState';
import { ScreenStates } from '@/design-system/states/ScreenStates';
import type { Words } from '@/i18n';
import {
  stepOf,
  STEPS,
  type Collection,
  type CollectionState,
  type Page,
  type Problem,
  type Trouble,
} from '@/services/collection';

/** What every page of the form is given: what stands, and what the member can do. */
export interface StepProps {
  readonly form: CollectionState;
  readonly flow: Omit<Collection, 'state' | 'subscribe' | 'timing' | 'lowSpace' | 'start'>;
  readonly offline: boolean;
}

/** What went wrong, and what was kept safe. */
const TROUBLE: Readonly<Record<Trouble['at'], readonly [what: Words, keptSafe: Words]>> = {
  start: ['meeting.not_started', 'meeting.not_started_safe'],
  answer: ['household.not_kept', 'household.not_kept_safe'],
  decline: ['consent.not_erased', 'consent.not_erased_safe'],
  save: ['review.not_saved', 'review.not_saved_safe'],
};
const FULL: Readonly<Record<Trouble['at'], Words>> = {
  start: 'space.full_nothing_lost',
  answer: 'space.full_earlier',
  decline: 'consent.not_erased_safe',
  save: 'space.full_draft',
};

function errorOf({ at, isFull }: Trouble): Pick<ErrorStateProps, 'what' | 'keptSafe'> {
  const [what, keptSafe] = TROUBLE[at];
  return isFull ? { what: 'space.full', keptSafe: FULL[at] } : { what, keptSafe };
}

/** The words beside a question that keeps the member on the page. */
export function problemWords(problem: Problem | undefined, isTyped: boolean): Words | undefined {
  if (problem === undefined) return undefined;
  if (problem === 'not_ten_digits') return 'household.not_ten_digits';
  return isTyped ? 'household.missing_text' : 'household.missing_choice';
}

export interface StepPageProps extends StepProps {
  readonly page: Page;
  readonly title: Words;
  /** In place of Next. */
  readonly action?: ReactNode;
  readonly nextWords?: Words;
  readonly children: ReactNode;
}

/** The frame of one page of the form: Back, the step, and Next, which is never switched off. */
export function StepPage(props: StepPageProps) {
  const { page, title, form, flow, offline, action, nextWords, children } = props;
  const { stage, trouble, isChanging } = form;
  const next = (
    <MainButton
      words={nextWords ?? (isChanging ? 'review.back' : 'common.next')}
      onPress={() => void flow.next()}
      testID="next"
    />
  );
  return (
    <ScreenStates
      state={trouble !== null ? 'error' : stage === 'opening' ? 'loading' : 'ready'}
      error={
        trouble === null ? undefined : { ...errorOf(trouble), onRetry: () => void flow.tryAgain() }
      }
      offline={offline}
      top={<TopBar title="home.add" onBack={flow.back} />}
      action={trouble === null ? (action ?? next) : undefined}
      testID={`step-${page}`}
    >
      <StepHeader step={stepOf[page]} of={STEPS} title={title} />
      {children}
    </ScreenStates>
  );
}
