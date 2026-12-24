import type { TextKey } from '@/i18n';

import { buildSection } from './build';
import { formsSection } from './forms';
import { lockSection } from './lock';
import { placesSection } from './places';
import { receiptsSection } from './receipts';
import { recordsSection } from './records';
import { sendingSection } from './sending';
import { timingsSection } from './timings';

/** One thing that was measured. It is drawn as `check-<section>-<line>`. */
export interface Line {
  readonly id: string;
  readonly words: TextKey;
  /** A number, a code, an ID or a hash: the same in both languages, and never a name or an answer. */
  readonly value: string;
  /** Null where nothing is right or wrong. Else `ok-<section>-<line>` or `failed-…` stands beside it. */
  readonly ok: boolean | null;
}

/** Whether the screen is still in sight. What takes long asks now and then, and stops. */
export type StillThere = () => boolean;

/** A button, `do-<action>`. What it found stands under it until it is pressed again. */
export interface Action {
  readonly id: string;
  /** Null where nobody is to press it by hand. Then only the address of a driver asks for it. */
  readonly words: TextKey | null;
  run(isStillThere: StillThere): Promise<readonly Line[]>;
}

export interface Section {
  readonly id: string;
  readonly title: TextKey;
  /** Read when the screen comes into sight, and again after every action. */
  lines(isStillThere: StillThere): Promise<readonly Line[]>;
  readonly actions?: readonly Action[];
}

/**
 * What the self-check screen shows, in this order. A stage adds one file and one line. The times
 * stand before the records, because the emulator jobs take what the log says in that order.
 */
export const SECTIONS: readonly Section[] = [
  buildSection,
  timingsSection,
  recordsSection,
  sendingSection,
  receiptsSection,
  formsSection,
  placesSection,
  lockSection,
];
