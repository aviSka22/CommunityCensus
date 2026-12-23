import type { ComponentType } from 'react';

import { UpdateGateScreen } from '@/screens/update/Update';
import { updates } from '@/services/update-status';

/** What a member reads before the tabs while a newer app is out. */
export interface UpdateNotice {
  /** Asked once at each start, of what this phone has noted, never of the server. */
  isDue(): Promise<boolean>;
  /** Stands in place of all screens until the member goes on. */
  readonly Screen: ComponentType<{ readonly onContinue: () => void }>;
}

/** Due once for each thing that there is to say: Home says it from then on. */
export const UPDATE_NOTICE: UpdateNotice = {
  async isDue() {
    const { status } = await updates.look();
    return status.kind !== 'none' && status.isNew;
  },
  Screen: UpdateGateScreen,
};
