import { AppText } from '@/design-system/base/AppText';
import { Card } from '@/design-system/components/structure/Card';
import { useLanguage, type Language, type TextKey } from '@/i18n';
import { isRefused } from '@/services/collection';

import { FormPage } from './FormPage';
import { nextWords, type StepProps } from './StepPage';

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
  const isDeclined = isRefused(form);
  return (
    <FormPage
      {...props}
      title="consent.title"
      // Whoever does not agree is asked nothing more.
      asks={({ code }) => !isDeclined || code === form.definition?.consent.count_question}
      nextWords={isDeclined ? 'consent.end' : nextWords(form)}
    >
      {() => (
        <>
          <AppText words="consent.read_aloud" tone="textSecondary" />
          <Notice language="kn" />
          {language === 'kn' ? null : <Notice language={language} />}
        </>
      )}
    </FormPage>
  );
}
