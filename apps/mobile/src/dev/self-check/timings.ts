import { stepTiming } from '@/dev/form-preview/step-timing';
import { appOpen } from '@/services/app-open';
import { MARKS, median, type Mark } from '@/services/collection';
import { appForm } from '@/services/collection/app-form';
import { pageTiming, TIMED_PAGES } from '@/services/entries/page-timing';

import { tellDriver } from '../to-driver';

import { measureForm } from './measure-form';
import { measurePages } from './measure-pages';
import type { Section } from './sections';

/** Of each, the newest that count. */
const LAST = 10;

const timeOf = (taken: readonly number[]): string => {
  const last = taken.slice(-LAST);
  const middle = median(last);
  return middle === null ? 'none' : `${middle} ms (${last.length})`;
};

/** `e2e/form/run.ts` reads these: everything that was taken since the app started. */
export const timingForLog = (taken: Readonly<Record<Mark, readonly number[]>>) =>
  MARKS.map((mark) => `timing ${mark} ${taken[mark].length} ${median(taken[mark]) ?? '-'}`);

/** How long seven things take on this phone, and in brackets how often each was timed. */
export const timingsSection: Section = {
  id: 'timings',
  title: 'self_check.timings',
  actions: [measureForm, measurePages],

  lines() {
    const taken = appForm.timing.taken();
    timingForLog(taken).forEach(tellDriver);
    return Promise.resolve([
      { id: 'open', words: 'self_check.time_open', value: timeOf(appOpen.taken()), ok: null },
      ...MARKS.map((mark) => ({
        id: mark,
        words: `self_check.time_${mark}` as const,
        value: timeOf(taken[mark]),
        ok: null,
      })),
      ...TIMED_PAGES.map((page) => ({
        id: page,
        words: `self_check.time_${page}` as const,
        value: timeOf(pageTiming.taken()[page]),
        ok: null,
      })),
      {
        id: 'preview_step',
        words: 'self_check.time_preview_step',
        value: timeOf(stepTiming.taken().step),
        ok: null,
      },
    ]);
  },
};
