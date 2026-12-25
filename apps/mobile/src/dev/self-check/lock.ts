import { appLock } from '@/services/app-lock';
import { OPEN_MS } from '@/services/app-lock/app-lock';
import { auth } from '@/services/auth';

import type { Action, Section } from './sections';

/** For a flow that cannot wait a quarter of an hour. */
const SOON_MS = 5000;

const lockAfter = (id: string, words: Action['words'], milliseconds: number): Action => ({
  ...{ id, words },
  run() {
    appLock.closeAfter(milliseconds);
    return Promise.resolve([]);
  },
});

/** How the three places open on this phone, and whether they are open now. Never a PIN. */
export const lockSection: Section = {
  id: 'lock',
  title: 'self_check.lock',

  async lines() {
    const by = auth.state().memberId === null ? 'nobody_signed_in' : (await appLock.look()).by;
    const now = appLock.isOpen() ? 'open' : 'locked';
    return [
      { id: 'way', words: 'self_check.lock_way', value: by, ok: null },
      { id: 'now', words: 'self_check.lock_now', value: now, ok: null },
    ];
  },
  actions: [
    lockAfter('lock-soon', 'self_check.lock_soon', SOON_MS),
    lockAfter('lock-usual', 'self_check.lock_usual', OPEN_MS),
  ],
};
