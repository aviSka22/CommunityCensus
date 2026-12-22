import { useRouter } from 'expo-router';
import { useState } from 'react';

import { MainButton } from '@/design-system/components/actions/buttons';
import { ChoiceRows, type Option } from '@/design-system/components/choices/ChoiceRow';
import { AppMark } from '@/design-system/components/structure/AppMark';
import { ScreenStates } from '@/design-system/states/ScreenStates';
import { setLanguage, useLanguage, useLanguageChosen, type Language } from '@/i18n';

/** Each language under its own name, whichever is chosen. */
const LANGUAGES: readonly Option<Language>[] = [
  { id: 'kn', words: 'language.kn' },
  { id: 'en', words: 'language.en' },
];

/** The first screen of the app. It works with no network. */
export function WelcomeScreen() {
  const router = useRouter();
  const language = useLanguage();
  const isChosen = useLanguageChosen();
  const [isAskedFirst, setIsAskedFirst] = useState(false);
  return (
    <WelcomeView
      chosen={isChosen ? language : null}
      isAskedFirst={isAskedFirst && !isChosen}
      onChoose={setLanguage}
      onContinue={() => {
        if (isChosen) router.push('/mobile');
        else setIsAskedFirst(true);
      }}
    />
  );
}

export interface WelcomeViewProps {
  readonly chosen: Language | null;
  /** Continue was pressed before a language was chosen. */
  readonly isAskedFirst: boolean;
  readonly onChoose: (language: Language) => void;
  readonly onContinue: () => void;
}

export function WelcomeView({ chosen, isAskedFirst, onChoose, onContinue }: WelcomeViewProps) {
  return (
    <ScreenStates
      state="ready"
      offline={false}
      action={<MainButton words="common.continue" onPress={onContinue} testID="continue" />}
      testID="welcome"
    >
      <AppMark />
      <ChoiceRows
        label="entry.welcome.choose"
        error={isAskedFirst ? 'entry.welcome.choose_first' : undefined}
        options={LANGUAGES}
        value={chosen}
        onChange={onChoose}
      />
    </ScreenStates>
  );
}
