import { useCallback, useEffect, useState } from 'react';

import type { StartState } from './gates';
import { UPDATE_NOTICE } from './update-notice';

/**
 * Looks once in each run of the app, when the gates before this one are open for the first time.
 * What the server says later waits for the next start: no page closes for it.
 */
export function useUpdateGate(isOpen: boolean, memberId: string | null) {
  const [updateNotice, setNotice] = useState<StartState['updateNotice']>(
    UPDATE_NOTICE === null ? 'passed' : 'looking',
  );
  useEffect(() => {
    if (!isOpen || updateNotice !== 'looking') return;
    let isCurrent = true;
    const become = (isDue: boolean) => {
      if (isCurrent) setNotice(isDue ? 'due' : 'passed');
    };
    // A phone where nobody is signed in has no notes to look at.
    const asked = memberId === null ? undefined : UPDATE_NOTICE?.isDue();
    Promise.resolve(asked ?? false).then(become, () => become(false));
    return () => {
      isCurrent = false;
    };
  }, [isOpen, memberId, updateNotice]);
  const pass = useCallback(() => setNotice('passed'), []);
  return { updateNotice, pass };
}

/** The notice in place of all screens. */
export function UpdateGate({ onContinue }: { readonly onContinue: () => void }) {
  return UPDATE_NOTICE === null ? null : <UPDATE_NOTICE.Screen onContinue={onContinue} />;
}
