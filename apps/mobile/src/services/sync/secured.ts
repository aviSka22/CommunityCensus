import type { AnswerPart } from './answer-part';

/**
 * What stands in a verified copy off the server's site becomes Secured (sync-protocol, section 10).
 * Package 17-T writes it, with the check of the signature. Until then no marker is taken.
 */
export const applyMarker: AnswerPart = () => Promise.resolve();
