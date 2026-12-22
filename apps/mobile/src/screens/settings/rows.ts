import type { Href } from 'expo-router';

import type { IconName } from '@/design-system/icons/paths';
import type { TextKey } from '@/i18n';

/** One row of Settings, which opens one screen. */
export interface SettingsRow {
  readonly id: string;
  readonly words: TextKey;
  readonly icon: IconName;
  readonly href: Href;
  /** Asked each time that Settings is drawn: false for a screen that this member cannot use. */
  isShown(): boolean;
}

/**
 * The rows from top to bottom, in the order of the screen map. A stage that builds a screen adds
 * its row here, never before the screen exists, and changes nothing else of Settings.
 */
export const SETTINGS_ROWS: readonly SettingsRow[] = [];
