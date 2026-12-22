import { Questions } from '@/design-system/components/structure/Questions';
import { HOUSEHOLD, isAsked } from '@/services/collection';

import { QuestionField } from './QuestionField';
import { StepPage, type StepProps } from './StepPage';

/** The questions about the family, in one scroll; the optional ones last. */
export function HouseholdView(props: StepProps) {
  const { answers } = props.form;
  return (
    <StepPage {...props} page="household" title="household.title">
      <Questions>
        {HOUSEHOLD.filter((question) => isAsked(question, answers)).map((question) => (
          <QuestionField key={question.code} question={question} {...props} />
        ))}
      </Questions>
    </StepPage>
  );
}
