import type { Language } from '@/i18n/translate';

export interface LanguageParts {
  /** What this phone speaks, and whether the server has yet to hear of it. */
  readonly chosen: () => { readonly language: Language; readonly isUnsent: boolean };
  readonly markSent: () => void;
  readonly memberId: () => string | null;
  readonly send: (memberId: string, language: Language) => Promise<unknown>;
}

/** Tells the server in which language it is to write to the member (S18). */
export function createLanguageToServer({ chosen, markSent, memberId, send }: LanguageParts) {
  let isAsking = false;
  return {
    /** Never fails: a choice that the server did not answer waits for the next contact. */
    async send(): Promise<void> {
      if (isAsking) return;
      isAsking = true;
      try {
        // The member can choose again while the server is asked.
        while (chosen().isUnsent) {
          const [member, { language }] = [memberId(), chosen()];
          if (member === null) return;
          await send(member, language);
          if (chosen().language === language) markSent();
        }
      } catch {
        return;
      } finally {
        isAsking = false;
      }
    },
  };
}
