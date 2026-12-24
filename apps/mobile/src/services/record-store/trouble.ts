export type RecordStoreTrouble =
  /** The phone has no space left. The draft is as it was. */
  | 'storage_full'
  /** The storage failed in another way. The draft is as it was. */
  | 'storage_failed'
  /** There is neither a draft nor a record with this ID. */
  | 'not_there'
  /** The place is missing, or the content is not the record's format: a fault in the app. */
  | 'not_recordable'
  /** Without the family's yes, or without the notice that was read to them, nothing is saved. */
  | 'consent_missing'
  /** The household was saved, so it is neither discarded nor counted as declined. */
  | 'has_saved_revision'
  /** The server has the household, or it was never saved: there is nothing to change. */
  | 'not_saved'
  /** The household is in a request, so nobody can say yet whether it can still be changed. */
  | 'sending'
  /** A change of the household is open already. */
  | 'already_open';

export class RecordStoreError extends Error {
  readonly trouble: RecordStoreTrouble;

  constructor(trouble: RecordStoreTrouble) {
    super(`record store: ${trouble}`);
    this.name = 'RecordStoreError';
    this.trouble = trouble;
  }
}
