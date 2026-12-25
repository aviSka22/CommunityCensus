import { AppText } from '@/design-system/base/AppText';
import { ChoiceRows, type Option } from '@/design-system/components/choices/ChoiceRow';
import { Card } from '@/design-system/components/structure/Card';
import { Questions } from '@/design-system/components/structure/Questions';
import { settings, useSettings, type Appearance } from '@/services/settings';

import { ChoicePage, useAroundChoices, type AroundChoices } from './ChoicePage';

type Theme = Appearance['theme'];
type TextSize = Appearance['textSize'];

const THEMES: readonly Option<Theme>[] = [
  { id: 'light', words: 'appearance.light' },
  { id: 'dark', words: 'appearance.dark' },
  { id: 'phone', words: 'appearance.phone' },
];
const TEXT_SIZES: readonly Option<TextSize>[] = [
  { id: 'normal', words: 'appearance.normal' },
  { id: 'large', words: 'appearance.large' },
  { id: 'extraLarge', words: 'appearance.extra_large' },
];

export function ThemeTextSizeScreen() {
  const around = useAroundChoices();
  const { theme, textSize } = useSettings();
  return (
    <ThemeTextSizeView
      {...around}
      theme={theme}
      textSize={textSize}
      onTheme={settings.chooseTheme}
      onTextSize={settings.chooseTextSize}
    />
  );
}

export interface ThemeTextSizeViewProps extends AroundChoices {
  readonly theme: Theme;
  readonly textSize: TextSize;
  readonly onTheme: (theme: Theme) => void;
  readonly onTextSize: (textSize: TextSize) => void;
}

export function ThemeTextSizeView(props: ThemeTextSizeViewProps) {
  const { theme, textSize, onTheme, onTextSize, ...around } = props;
  return (
    <ChoicePage {...around} title="settings.theme_text_size" testID="settings-look-page">
      <Questions>
        <ChoiceRows
          label="settings.theme"
          options={THEMES}
          value={theme}
          onChange={onTheme}
          testID="theme"
        />
        <ChoiceRows
          label="settings.text_size"
          options={TEXT_SIZES}
          value={textSize}
          onChange={onTextSize}
          testID="text-size"
        />
        {/* Kannada, whatever the app speaks: its joined letters need the size more than others. */}
        <Card testID="sample">
          <AppText words="settings.sample" tone="textSecondary" />
          <AppText words="settings.sample_sentence" language="kn" role="question" />
        </Card>
      </Questions>
    </ChoicePage>
  );
}
