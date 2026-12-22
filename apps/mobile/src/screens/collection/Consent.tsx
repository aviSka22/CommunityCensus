import { AppText } from '@/design-system/base/AppText';
import { Card } from '@/design-system/components/structure/Card';
import { Questions } from '@/design-system/components/structure/Questions';
import { useLanguage, type Language, type TextKey } from '@/i18n';
import { CONSENT, CONTACT, COUNT } from '@/services/collection';

import { QuestionField } from './QuestionField';
import { StepPage, type StepProps } from './StepPage';

/**
 * Who is collecting, why, what is recorded, who will see names, how a record is corrected or
 * erased, and whom to call (Part 9). The wording stands in until the lawyer has seen it (D3).
 */
const NOTICE: readonly TextKey[] = [
  'consent.notice_who',
  'consent.notice_why',
  'consent.notice_what',
  'consent.notice_seen',
  'consent.notice_rights',
  'consent.notice_phone',
];

function Notice({ language }: { language: Language }) {
  return (
    <Card>
      {NOTICE.map((words) => (
        <AppText key={words} words={words} language={language} testID={`notice-${language}`} />
      ))}
    </Card>
  );
}

/** Read aloud in Kannada, so the Kannada stands first in both languages of the app. */
export function ConsentView(props: StepProps) {
  const { form } = props;
  const language = useLanguage();
  const isDeclined = form.answers[COUNT.code] === 'no';
  return (
    <StepPage
      {...props}
      page="consent"
      title="consent.title"
      nextWords={isDeclined ? 'consent.end' : undefined}
    >
      <AppText words="consent.read_aloud" tone="textSecondary" />
      <Questions>
        <Notice language="kn" />
        {language === 'kn' ? null : <Notice language={language} />}
        {CONSENT.filter((question) => !isDeclined || question !== CONTACT).map((question) => (
          <QuestionField key={question.code} question={question} {...props} />
        ))}
      </Questions>
    </StepPage>
  );
}
