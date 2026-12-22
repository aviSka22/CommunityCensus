import type { FinalAnswers } from '@/services/record-store/types';

import { isRefused } from './consent';
import { isFull, type Desk } from './desk';
import { COUNT, NOTICE_VERSION, PAGES, type Page } from './fixed-form';
import { problemsOn } from './hard-checks';
import { finalAnswers } from './questions';
import { CLOSED } from './state';

/** The last page: from it to one question, and to the household that is saved for good. */
export interface Reviewing {
  /** From Review to one question. */
  change(page: Page, code: string): void;
  save(): Promise<void>;
}

export function createReviewing(desk: Desk): Reviewing {
  const { timing, set } = desk;

  /** The draft stays at Review: that is where it opens again. */
  function change(page: Page, code: string): void {
    // A row of Review can still be tapped while Save is under way.
    if (desk.state().stage !== 'form') return;
    timing.begin('step');
    set({ page, problems: {}, look: { at: code }, isChanging: true });
  }

  return {
    change,
    async save() {
      const mine = desk.form;
      if (mine === null || desk.state().stage !== 'form') return;
      const { records, draft } = mine;
      // The family has changed its mind, and the member came back here without going on from there.
      if (isRefused(desk)) return change('consent', COUNT.code);
      for (const page of PAGES) {
        const problems = problemsOn(page, desk.state());
        if (Object.keys(problems).length > 0) return desk.stopAt(page, problems, true);
      }
      const { atHome } = desk.state();
      const { consentAt } = desk;
      if (atHome === null || consentAt === null) return;
      // Read before the wait: when somebody signs in during it, no answer stands here any more.
      const final: FinalAnswers = {
        answers: finalAnswers(desk.state().answers),
        persons: {},
        consent: { at: consentAt, notice_version: NOTICE_VERSION },
        // The location rule is off until S15, which keeps the reading in the draft.
        location: { reason: 'rule_off' },
        flags: [],
        atHome,
      };
      // From here the button is off, so a second tap finds nothing to press.
      set({ stage: 'saving', trouble: null });
      timing.begin('save');
      const isWritten = await desk.settle();
      if (desk.form === mine && !isWritten) {
        timing.forget();
        return set({ stage: 'form' });
      }
      try {
        const { reference } = await records.save(draft.recordId, final);
        if (desk.form !== mine) return;
        desk.form = null;
        desk.dropUnwritten();
        set({ ...CLOSED, stage: 'saved', reference });
      } catch (error) {
        if (desk.form !== mine) return;
        timing.forget();
        set({ stage: 'form', trouble: { at: 'save', isFull: isFull(error) } });
      }
    },
  };
}
