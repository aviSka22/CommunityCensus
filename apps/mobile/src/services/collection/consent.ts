import type { Clock } from '@/storage/ports';

import type { Desk, Form } from './desk';
import { COUNT } from './fixed-form';
import { CLOSED } from './state';

export const isRefused = (desk: Desk): boolean => desk.state().answers[COUNT.code] === 'no';

/** The time of the consent is that of the first answer to the notice. */
export function noteConsent(desk: Desk, clock: Clock): void {
  if (desk.consentAt !== null) return;
  const at = `${clock.now().toISOString().slice(0, 19)}Z`;
  desk.consentAt = at;
  desk.keep('consentAt', (records, draftId) => records.putProgress(draftId, { consentAt: at }));
}

/** Nothing about a family that does not agree is stored, whatever was written before. */
export async function forget(desk: Desk, form: Form): Promise<void> {
  if (!(await desk.forget(form)) || desk.form !== form) return;
  desk.form = null;
  desk.set({ ...CLOSED, isDeclined: true });
}
