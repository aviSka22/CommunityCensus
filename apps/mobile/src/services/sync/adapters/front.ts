import { AppState } from 'react-native';

import type { Front } from '../triggers';

/**
 * An iPhone also calls an app inactive that it only covers for a moment, such as with its own
 * notices. That is no leaving, and coming back from it is no opening.
 */
const isInFront = (): boolean => AppState.currentState !== 'background';

export const front: Front = {
  isInFront,
  onChange(listener) {
    let was = isInFront();
    const heard = AppState.addEventListener('change', (state) => {
      const is = state === 'background' ? false : state === 'active' ? true : was;
      if (is === was) return;
      was = is;
      listener(is);
    });
    return () => heard.remove();
  },
};
