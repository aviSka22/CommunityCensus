import type { Draft } from './types';

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Whether nothing was written in a draft for seven days or more. It is only shown: the app never
 * removes a draft, however old it is, and a phone whose clock is wrong is wrong here for no more
 * than that.
 */
export const isOld = ({ updatedAt }: Pick<Draft, 'updatedAt'>, now: Date): boolean =>
  now.getTime() - Date.parse(updatedAt) >= SEVEN_DAYS_MS;
