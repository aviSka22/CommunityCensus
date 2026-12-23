import { newerNotUnderstood } from '@/services/form-engine';
import { localStore } from '@/services/local-store';

import type { Section } from './sections';

/** The versions of the form: numbers and states only, the same in both languages. */
export const formsSection: Section = {
  id: 'forms',
  title: 'self_check.forms',

  lines() {
    const forms = localStore.forms();
    const held = [...forms.versions()]
      .sort((a, b) => a.versionNo - b.versionNo)
      .map(({ versionNo, status }) => `${versionNo} ${status}`);
    const waiting = newerNotUnderstood(forms, new Date());
    return Promise.resolve([
      { id: 'held', words: 'self_check.forms_held', value: held.join(', '), ok: null },
      {
        id: 'not-understood',
        words: 'self_check.forms_not_understood',
        value: waiting.join(', ') || 'none',
        ok: waiting.length === 0,
      },
    ]);
  },
};
