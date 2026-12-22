import { MainButton } from '@/design-system/components/actions/buttons';
import { ReviewRow } from '@/design-system/components/records/ReviewRow';
import { useLanguage, type Words } from '@/i18n';
import {
  CONSENT,
  HOUSEHOLD,
  isAsked,
  isGiven,
  MEETING,
  optionWords,
  type Question,
} from '@/services/collection';
import type { Answers } from '@/services/record-store/types';

import { placeLine } from './Place';
import { StepPage, type StepProps } from './StepPage';

function answerWords(question: Question, answers: Answers): Words {
  const answer = answers[question.code];
  if (!isGiven(answer)) return 'glossary.not_answered';
  const text = String(answer);
  return question.options.includes(text) ? optionWords(question, text) : { text };
}

/** Everything that was answered, before it is saved. A line leads to its question and back. */
export function ReviewView(props: StepProps) {
  const { form, flow } = props;
  const { answers, atHome, place, stage } = form;
  const language = useLanguage();
  const isSaving = stage === 'saving';
  const rowsOf = (page: 'consent' | 'household', questions: readonly Question[]) =>
    questions
      .filter((question) => isAsked(question, answers))
      .map((question) => (
        <ReviewRow
          key={question.code}
          question={question.label}
          answer={answerWords(question, answers)}
          onChange={() => flow.change(page, question.code)}
          testID={`review-${question.code}`}
        />
      ));
  return (
    <StepPage
      {...props}
      page="review"
      title="review.title"
      action={
        <MainButton
          words={isSaving ? 'review.saving' : 'glossary.save'}
          busy={isSaving}
          onPress={() => void flow.save()}
          testID="save"
        />
      }
    >
      <ReviewRow
        question="review.where"
        answer={MEETING.find(({ id }) => id === atHome)?.words ?? 'glossary.not_answered'}
        onChange={() => flow.change('meeting', 'at_home')}
        testID="review-at_home"
      />
      {rowsOf('consent', CONSENT)}
      <ReviewRow
        question="review.lives"
        answer={place === null ? 'glossary.not_answered' : { text: placeLine(place, language) }}
        onChange={() => flow.change('place', 'place')}
        testID="review-place"
      />
      {rowsOf('household', HOUSEHOLD)}
    </StepPage>
  );
}
