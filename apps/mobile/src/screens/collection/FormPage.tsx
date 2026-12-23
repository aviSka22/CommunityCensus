import type { Words } from '@/i18n';
import { FormStep, type FormStepProps } from '@/design-system/form/FormStep';
import { leftOut, pageOf, stepOfPage } from '@/services/collection';

import { useLocation } from './LocationStatus';
import { aroundStep, nextWords, StepPage, useHelp, type StepProps } from './StepPage';

/** What a page changes of its form, where it is not like all others. */
type Own = Partial<
  Pick<
    FormStepProps,
    'asks' | 'people' | 'onNext' | 'nextWords' | 'nextBusy' | 'nextID' | 'children' | 'onShow'
  >
>;

export interface FormPageProps extends StepProps, Own {
  readonly title: Words;
}

/** A page of questions of the form: which ones is the flow's to say, and the engine draws them. */
export function FormPage({ form, flow, offline, title, asks = () => true, ...own }: FormPageProps) {
  const { onHelp, sheet } = useHelp();
  const location = useLocation({ form, flow });
  const { page, definition } = form;
  const step = { form, flow, offline };
  // There is no form yet while one is opened, or where none could be.
  if (definition === null) {
    return (
      <StepPage {...step} title={title}>
        {null}
      </StepPage>
    );
  }
  return (
    <>
      <FormStep
        {...aroundStep(step)}
        page={page}
        title={title}
        onHelp={onHelp}
        status={location.line}
        step={stepOfPage(page)}
        asks={(question) => pageOf(question) === page && asks(question)}
        definition={definition}
        given={form}
        today={form.today}
        isOnThisPhone={flow.lookups.isOnThisPhone}
        lastSubCommunity={form.lastSubCommunity}
        leavesOut={leftOut(form.persons)}
        look={form.look}
        onAnswer={({ code }, person, answer) => flow.answer(code, answer, person)}
        onLeave={({ code }, person) => flow.leaveField(code, person)}
        passed={form.passed}
        onNext={(passed) => void flow.next(passed)}
        nextWords={nextWords(form)}
        {...own}
      />
      {sheet}
      {location.sheet}
    </>
  );
}
