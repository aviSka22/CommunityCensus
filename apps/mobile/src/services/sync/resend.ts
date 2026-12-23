import type { AnswerPart } from './answer-part';

/**
 * What a restore of the server has lost goes again (sync-protocol, section 5). Package 17-T writes
 * it, with the check of the signature. Until then no instruction is taken, so nothing moves by one.
 */
export const applyResend: AnswerPart = () => Promise.resolve();
