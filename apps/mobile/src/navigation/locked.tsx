import type { ReactNode } from 'react';

import { UnlockScreen } from '@/screens/entry/Unlock';
import { useIsUnlocked } from '@/services/app-lock';

/**
 * Stands before what the lock guards: a saved household, the Team tab and the area of the data
 * team, and nothing else (PA-36). While it is locked the page inside is not there at all, so
 * nothing of it is read or drawn. Its address stays, and so the member comes to the same page.
 */
export function Locked({ children }: { readonly children: ReactNode }) {
  return useIsUnlocked() ? children : <UnlockScreen />;
}
