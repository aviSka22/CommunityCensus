import { useSyncExternalStore } from 'react';

import type { Language } from '@/i18n';
import { auth, server } from '@/services/auth';
import { engine } from '@/services/sending';
import { onContact } from '@/services/sync/contact';
import { devicePreferences, type Appearance } from '@/storage/device-prefs';

import { createLanguageToServer } from './language';

export type { Appearance } from '@/storage/device-prefs';

const { subscribe, all, isKept } = devicePreferences;

const toServer = createLanguageToServer({
  chosen: () => ({ language: all().language, isUnsent: all().languageUnsent === 'yes' }),
  markSent: () => devicePreferences.set('languageUnsent', 'no'),
  memberId: () => auth.state().memberId,
  send: (member, language) =>
    server.send('put', '/v1/me/language', { as: { member }, body: { language } }),
});

/**
 * What a member chooses in Settings. Every open page follows it at once, and the phone keeps it:
 * it is the phone's own and not the member's, for the app speaks before anyone is signed in.
 */
export const settings = {
  chooseLanguage(language: Language): void {
    if (language === all().language) return;
    devicePreferences.change({ language, languageUnsent: 'yes' });
    void toServer.send();
  },
  chooseTheme: (theme: Appearance['theme']): void => devicePreferences.set('theme', theme),
  chooseTextSize: (size: Appearance['textSize']): void => devicePreferences.set('textSize', size),
  /** Tries again to write what could not be kept. */
  keep: (): void => devicePreferences.keep(),
  /** From here on a language that is still to be sent goes at the next contact. Gives what ends that. */
  start: () => onContact(engine, () => void toServer.send()),
};

/** What is chosen now, followed. `isKept` is false while the phone could not write it down. */
export function useSettings(): Appearance & { readonly isKept: boolean } {
  const { language, theme, textSize } = useSyncExternalStore(subscribe, all, all);
  return { language, theme, textSize, isKept: useSyncExternalStore(subscribe, isKept, isKept) };
}
