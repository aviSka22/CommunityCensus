import type { Href } from 'expo-router';

import type { IconName } from '@/design-system/icons/paths';
import type { TextKey } from '@/i18n';
import { readTestPage } from '@/services/app-info';

/** One row of Settings, which opens one screen. */
export interface SettingsRow {
  readonly id: string;
  readonly words: TextKey;
  readonly icon: IconName;
  readonly href: Href;
  /** Asked each time that Settings is drawn: false for a screen that this member cannot use. */
  isShown(): boolean;
}

const testPage = readTestPage();

/**
 * The rows from top to bottom, in the order of the screen map. A stage that builds a screen adds
 * its row here, never before the screen exists, and changes nothing else of Settings.
 */
export const SETTINGS_ROWS: readonly SettingsRow[] = [
  {
    id: 'language',
    words: 'settings.language',
    icon: 'language',
    href: '/settings/language',
    isShown: () => true,
  },
  {
    id: 'theme-text-size',
    words: 'settings.theme_text_size',
    icon: 'textSize',
    href: '/settings/theme-text-size',
    isShown: () => true,
  },
  {
    id: 'app-lock',
    words: 'lock.settings',
    icon: 'lock',
    href: '/settings/app-lock',
    isShown: () => true,
  },
  // The last one, in test builds only: production has no such page.
  {
    id: 'test-page',
    words: 'self_check.title',
    icon: 'information',
    href: (testPage ?? '/') as Href,
    isShown: () => testPage !== null,
  },
];
