import { readAppInfo, readReceiptKeys } from '@/services/app-info';

import type { Section } from './sections';

/** What this build is, and whose receipts it believes. */
export const buildSection: Section = {
  id: 'build',
  title: 'self_check.build',

  lines() {
    const { variant, version, buildNumber } = readAppInfo();
    const keys = readReceiptKeys().map(({ key_id }) => key_id);
    return Promise.resolve([
      { id: 'variant', words: 'self_check.variant', value: variant, ok: null },
      { id: 'version', words: 'self_check.version', value: version, ok: null },
      { id: 'number', words: 'self_check.build_number', value: buildNumber, ok: null },
      {
        id: 'receipt-keys',
        words: 'self_check.receipt_keys',
        value: keys.join(', ') || 'none',
        // Without a key no household of this build can ever count as sent.
        ok: keys.length > 0,
      },
    ]);
  },
};
