import type { RecordStore } from '@/services/record-store/store';
import { RecordStoreError } from '@/services/record-store/trouble';

/**
 * What came of the wish to change a household.
 * - `open`: its change is open now, and the form can be opened on it.
 * - `sent`: the server has it by now, and nobody changes it from a phone any more.
 * - `full`, `failed`: the phone could not. Nothing was changed.
 */
export type BegunChange = 'open' | 'sent' | 'full' | 'failed';

export interface ChangeParts {
  readonly records: Pick<RecordStore, 'openChangeDraft'>;
  /** Of the engine: when a household is in no request any more. */
  readonly whenSettled: (id: string) => Promise<void>;
}

const CAME_OF: Readonly<Partial<Record<RecordStoreError['trouble'], BegunChange>>> = {
  // It was begun before. Its answers are never written over.
  already_open: 'open',
  not_saved: 'sent',
  storage_full: 'full',
};

/** One that is in a request is waited for: a receipt may come, and then it is sent (section 8). */
export async function beginChange(
  { records, whenSettled }: ChangeParts,
  id: string,
): Promise<BegunChange> {
  for (;;) {
    await whenSettled(id);
    try {
      await records.openChangeDraft(id);
      return 'open';
    } catch (error) {
      const trouble = error instanceof RecordStoreError ? error.trouble : null;
      // A run has taken it right after the last one let it go.
      if (trouble === 'sending') continue;
      return (trouble === null ? undefined : CAME_OF[trouble]) ?? 'failed';
    }
  }
}
