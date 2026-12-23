import type { ComponentType } from 'react';

/** What a member reads before the tabs while a newer app is out. */
export interface UpdateNotice {
  /** Asked once at each start, of what this phone has noted, never of the server. */
  isDue(): Promise<boolean>;
  /** Stands in place of all screens until the member goes on. */
  readonly Screen: ComponentType<{ readonly onContinue: () => void }>;
}

/** S18's package 18-H puts the notice here. Null: nothing is asked, and everyone passes. */
export const UPDATE_NOTICE: UpdateNotice | null = null;
