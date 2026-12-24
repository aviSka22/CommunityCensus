/** So many wrong tries bring no wait. */
const FREE_TRIES = 4;
/** After the fifth wrong try, the sixth and so on, in seconds (stage S19, engineering default). */
const WAITS_SECONDS = [30, 60, 5 * 60, 15 * 60, 30 * 60];

/** After this many, only a sign-in with a code opens the places again (PA-36). */
export const LAST_TRY = 10;

/** How long the next try has to wait after so many wrong ones, in seconds. */
export const waitAfter = (wrongTries: number): number =>
  WAITS_SECONDS[wrongTries - FREE_TRIES - 1] ?? 0;
