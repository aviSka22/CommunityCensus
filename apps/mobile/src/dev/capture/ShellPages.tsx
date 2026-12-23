import { AnnouncementsView } from '@/screens/announcements/Announcements';
import { EntriesView } from '@/screens/entries/Entries';
import { LanguageView } from '@/screens/settings/Language';
import { SETTINGS_ROWS } from '@/screens/settings/rows';
import { SettingsView } from '@/screens/settings/Settings';
import { ThemeTextSizeView } from '@/screens/settings/ThemeTextSize';
import { useSettings } from '@/services/settings';

import { nothing } from '../gallery/Example';

import type { CapturedScreenProps } from './screens';

export function EntriesPage() {
  return <EntriesView offline={false} onAdd={nothing} />;
}

export function AnnouncementsPage() {
  return <AnnouncementsView offline={false} />;
}

export function SettingsPage() {
  return <SettingsView rows={SETTINGS_ROWS} offline={false} onOpen={nothing} onBack={nothing} />;
}

/** What is chosen on these pages is what they are drawn in. */
const around = (fixture: string) => ({
  isKept: fixture !== 'not-kept',
  onKeep: nothing,
  offline: false,
  onBack: nothing,
});

export function LanguagePage({ fixture }: CapturedScreenProps) {
  const { language } = useSettings();
  return <LanguageView {...around(fixture)} language={language} onChoose={nothing} />;
}

export function ThemeTextSizePage({ fixture }: CapturedScreenProps) {
  const { theme, textSize } = useSettings();
  return (
    <ThemeTextSizeView
      {...around(fixture)}
      theme={theme}
      textSize={textSize}
      onTheme={nothing}
      onTextSize={nothing}
    />
  );
}
