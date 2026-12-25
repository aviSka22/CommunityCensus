import type { Sha256 } from '@/storage/ports';

import { hashOf } from './hash';
import { RecordStoreError } from './trouble';
import type { RecordContent, Revision } from './types';

/**
 * What one revision says. The bytes of a household are written once and never change. What the
 * storage has spoilt would be shown, or changed and sent, as if the family had said it.
 */
export async function contentOf(
  sha256: Sha256,
  { bytes, hash }: Pick<Revision, 'bytes' | 'hash'>,
): Promise<RecordContent> {
  if ((await hashOf(sha256, bytes)) !== hash) throw new RecordStoreError('storage_failed');
  return JSON.parse(new TextDecoder().decode(bytes)) as RecordContent;
}
