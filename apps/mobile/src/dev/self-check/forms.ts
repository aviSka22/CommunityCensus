import { newerNotUnderstood } from '@/services/form-engine';
import { localStore } from '@/services/local-store';
import type { LocationRule } from '@/services/record-store/types';

import type { Section } from './sections';

const RULES: readonly LocationRule[] = ['off', 'required', 'try'];
/** `required 1, try 1`: of how many places the server has told each rule of the location. */
function countOf(rules: readonly LocationRule[]): string {
  const counts = RULES.map((one) => ({ one, count: rules.filter((rule) => rule === one).length }));
  const told = counts.filter(({ count }) => count > 0);
  return told.map(({ one, count }) => `${one} ${count}`).join(', ') || 'none';
}

/**
 * The versions of the form and the rules of the location, which come from the server together:
 * numbers and states only, the same in both languages.
 */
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
      {
        id: 'location-rules',
        words: 'self_check.location_rules',
        value: countOf([...forms.locationRules().values()]),
        ok: null,
      },
    ]);
  },
};
