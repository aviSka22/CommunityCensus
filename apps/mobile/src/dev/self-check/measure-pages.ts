import { router } from 'expo-router';

import { pageTiming, type TimedPage } from '@/services/entries/page-timing';
import { localStore } from '@/services/local-store';

import { numberAsked } from '../to-driver';

import { settled, untilTimed } from './press-timed';
import type { Action } from './sections';

const TIMES = 10;

/** Opens a page as a tap on it does. */
const open = (page: TimedPage, go: () => void): Promise<boolean> =>
  untilTimed(
    () => pageTiming.taken()[page],
    () => {
      pageTiming.begin(page);
      go();
    },
  );

/**
 * Opens My entries from Home, and from there the newest household, ten times each, so that their
 * times can be read here (S18, FV-S18-02). The phone has to hold 500 households for that.
 */
export const measurePages: Action = {
  id: 'measure-pages',
  words: 'self_check.measure_pages',

  async run() {
    const [newest] = (await localStore.records()?.listRecords()) ?? [];
    let opened = 0;
    while (newest !== undefined && opened < TIMES) {
      router.navigate('/');
      const isList = await open('entries', () => router.navigate('/entries'));
      const isRecord = await open('record', () => router.push(`/record/${newest.id}`));
      if (!isList || !isRecord) break;
      opened += 1;
      await settled();
      router.back();
    }
    if (newest !== undefined) router.navigate({ pathname: '/self-check', params: numberAsked() });
    return [
      {
        ...{ id: 'opened', words: 'self_check.opened', value: `${opened} of ${TIMES}` },
        ok: opened === TIMES,
      },
    ];
  },
};
