import type { GestureResponderEvent } from 'react-native';

/** A finger that comes down twice has done so by then; one that was moved elsewhere has not. */
export const SECOND_TAP_MS = 400;
/** Android's own measure, in points of the screen: taps further apart are not a double tap. */
const ONE_SPOT = 100;
/** For what stands in the page: it has moved since, so a tap was aimed at nothing that is there. */
export const ANYWHERE = Infinity;

let last = { at: -Infinity, x: NaN, y: NaN };

/**
 * The second tap of a double tap lands on whatever has come in place of what was tapped: on Done,
 * when Save made the Saved screen, or on an answer of the next question. It is not meant for that,
 * so it does not count. A button still takes a quick tap on another spot, as Next after an answer.
 */
export function onceForTwo(onPress: () => void, within = ONE_SPOT) {
  return (event?: GestureResponderEvent): void => {
    const before = last;
    // The tap of a screen reader has no place, and then the time alone decides.
    const x = event?.nativeEvent.pageX ?? NaN;
    const y = event?.nativeEvent.pageY ?? NaN;
    last = { at: performance.now(), x, y };
    const since = last.at - before.at;
    const isApart = Math.hypot(x - before.x, y - before.y) > within;
    // A clock that went back says nothing, and no button may be dead because of it.
    const isSecond = since >= 0 && since < SECOND_TAP_MS && !isApart;
    if (!isSecond) onPress();
  };
}

/**
 * For what is tapped one after another in a hurry, as rows to tick: each of those taps counts. The
 * second tap of a double tap on something else does not, because the page has moved under it.
 */
export function unlessSecond(onPress: () => void) {
  return (): void => {
    const since = performance.now() - last.at;
    if (since < 0 || since >= SECOND_TAP_MS) onPress();
  };
}
