import { AppText } from '@/design-system/base/AppText';
import { Card } from '@/design-system/components/structure/Card';
import { useLanguage, type Language } from '@/i18n';
import { isRefused } from '@/services/collection';

import { FormPage } from './FormPage';
import { nextWords, type StepProps } from './StepPage';

interface NoticeProps {
  /** One sentence on each line. */
  readonly text: string;
  readonly language: Language;
}
const Notice = ({ text, language }: NoticeProps) => (
  <Card>
    {text.split('\n').map((line) => (
      <AppText
        key={line}
        words={{ text: line }}
        language={language}
        testID={`notice-${language}`}
      />
    ))}
  </Card>
);

/**
 * The notice of the version that this household was begun on. The member reads it aloud in Kannada,
 * so the Kannada stands first in both languages of the app.
 */
export function ConsentView(props: StepProps) {
  const { form } = props;
  const language = useLanguage();
  const notice = form.definition?.consent;
  const count = notice?.count_question ?? '';
  return (
    <FormPage
      {...props}
      title="consent.title"
      // Nothing more is asked before the family has agreed to be counted.
      asks={({ code }) => code === count || form.answers[count] === 'yes'}
      // After a No the village is asked, also where the page was opened from Review.
      nextWords={isRefused(form) ? 'common.next' : nextWords(form)}
    >
      {() =>
        notice === undefined ? null : (
          <>
            <AppText words="consent.read_aloud" tone="textSecondary" />
            <Notice text={notice.text.kn} language="kn" />
            {language === 'kn' ? null : <Notice text={notice.text[language]} language={language} />}
            <AppText
              words={{
                key: 'consent.notice_version',
                values: { version: String(notice.notice_version) },
              }}
              tone="textSecondary"
              testID="version-of-notice"
            />
          </>
        )
      }
    </FormPage>
  );
}
