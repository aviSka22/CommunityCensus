import { ChoiceRows } from '@/design-system/components/choices/ChoiceRow';
import { LANGUAGES, type Language } from '@/i18n';
import { settings, useSettings } from '@/services/settings';

import { ChoicePage, useAroundChoices, type AroundChoices } from './ChoicePage';

export function LanguageScreen() {
  const around = useAroundChoices();
  const { language } = useSettings();
  return <LanguageView {...around} language={language} onChoose={settings.chooseLanguage} />;
}

export interface LanguageViewProps extends AroundChoices {
  readonly language: Language;
  readonly onChoose: (language: Language) => void;
}

export function LanguageView({ language, onChoose, ...around }: LanguageViewProps) {
  return (
    <ChoicePage {...around} title="settings.language" testID="settings-language-page">
      <ChoiceRows
        label="entry.welcome.choose"
        options={LANGUAGES}
        value={language}
        onChange={onChoose}
      />
    </ChoicePage>
  );
}
