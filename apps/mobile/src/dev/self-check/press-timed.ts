/** Longer than a page takes to show what was answered on it, which is no part of what follows. */
const SETTLED_MS = 300;
/** What has not come by then never will. */
const LONGEST_MS = 10_000;
const LOOK_MS = 10;

const pause = (ms: number) => new Promise<void>((goOn) => setTimeout(goOn, ms));
export const settled = () => pause(SETTLED_MS);

/** Looks until it is so, and no longer than this. Says whether it came to be. */
export async function comesToBe(isSo: () => boolean, longest = LONGEST_MS): Promise<boolean> {
  for (let ms = 0; !isSo() && ms < longest; ms += LOOK_MS) await pause(LOOK_MS);
  return isSo();
}

/**
 * Does what a button does, and waits until that was timed: then its page is on the screen. Says
 * whether it came.
 */
export async function untilTimed(
  taken: () => readonly number[],
  button: () => void | Promise<void>,
): Promise<boolean> {
  await settled();
  const before = taken();
  await button();
  return comesToBe(() => taken() !== before);
}
