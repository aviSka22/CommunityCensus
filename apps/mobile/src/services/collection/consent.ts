import { CLOSED, type Desk, type Form } from './desk';

/** The time of the consent is that of the first answer to the notice. */
export function noteConsent(desk: Desk): void {
  if (desk.consentAt !== null) return;
  const at = `${desk.parts.clock.now().toISOString().slice(0, 19)}Z`;
  desk.consentAt = at;
  desk.keep('consentAt', (records, draftId) => records.putProgress(draftId, { consentAt: at }));
}

/** Nothing about a family that does not agree is stored, whatever was written before. */
export async function forget(desk: Desk, form: Form): Promise<void> {
  if (!(await desk.forget(form)) || desk.form !== form) return;
  desk.form = null;
  desk.set({ ...CLOSED, isDeclined: true });
}
