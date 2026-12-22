import type { Answers, Place, YesOrNo } from '@/services/record-store/types';

import type { Page } from './fixed-form';
import type { Problems } from './hard-checks';

/** What did not work, for the words of the error state. What was typed stays on the screen. */
export interface Trouble {
  readonly at: 'start' | 'answer' | 'decline' | 'save';
  readonly isFull: boolean;
}

export interface CollectionState {
  readonly stage: 'closed' | 'opening' | 'form' | 'saving' | 'saved';
  readonly page: Page;
  readonly atHome: YesOrNo | null;
  readonly answers: Answers;
  /** The remembered place stands here until the member confirms it or takes another. */
  readonly place: Place | null;
  readonly problems: Problems;
  /** The question to bring into sight. A new object each time it is to move. */
  readonly look: { readonly at: string } | null;
  /** The page was opened from Review, and leads back to it. */
  readonly isChanging: boolean;
  readonly trouble: Trouble | null;
  /** The last family did not agree, and nothing about it was stored. */
  readonly isDeclined: boolean;
  readonly reference: string | null;
}

export const CLOSED: CollectionState = {
  stage: 'closed',
  page: 'meeting',
  atHome: null,
  answers: {},
  place: null,
  problems: {},
  look: null,
  isChanging: false,
  trouble: null,
  isDeclined: false,
  reference: null,
};
