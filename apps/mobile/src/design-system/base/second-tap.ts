/** A finger that comes down twice has done so by then; one that was moved to a button has not. */
export const SECOND_TAP_MS = 400;

let last = -Infinity;

/**
 * The second tap of a double tap lands on whatever has come in place of the button: on Done, when
 * Save made the Saved screen. It is not meant for that, so a button takes no tap so soon after
 * another button's.
 */
export function onceForTwo(onPress: () => void): () => void {
  return () => {
    const now = performance.now();
    const since = now - last;
    last = now;
    // A clock that went back says nothing, and no button may be dead because of it.
    const isSecond = since >= 0 && since < SECOND_TAP_MS;
    if (!isSecond) onPress();
  };
}
