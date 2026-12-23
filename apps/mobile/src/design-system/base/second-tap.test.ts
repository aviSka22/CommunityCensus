/** @jest-environment node */
import type { GestureResponderEvent } from 'react-native';

import { ANYWHERE, onceForTwo, SECOND_TAP_MS, unlessSecond } from './second-tap';

/** A tap of a finger. One of a screen reader has no place. */
const at = (pageX: number, pageY: number) =>
  ({ nativeEvent: { pageX, pageY } }) as GestureResponderEvent;

describe('two taps in a hurry', () => {
  let now = 0;
  beforeEach(() => {
    now += 10_000;
    jest.spyOn(performance, 'now').mockImplementation(() => now);
  });
  afterEach(() => jest.restoreAllMocks());

  it('are one, whatever button stands there for the second', () => {
    const [save, done] = [jest.fn(), jest.fn()];
    onceForTwo(save)();
    now += SECOND_TAP_MS - 1;
    onceForTwo(done)();
    expect(save).toHaveBeenCalledTimes(1);
    expect(done).not.toHaveBeenCalled();
    // Nor is a third that follows as fast.
    now += SECOND_TAP_MS - 1;
    onceForTwo(done)();
    expect(done).not.toHaveBeenCalled();
    now += SECOND_TAP_MS;
    onceForTwo(done)();
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('are two on two spots: an answer, and Next right after it', () => {
    const [answer, next] = [jest.fn(), jest.fn()];
    onceForTwo(answer, ANYWHERE)(at(180, 300));
    now += 250;
    onceForTwo(next)(at(200, 600));
    expect(next).toHaveBeenCalledTimes(1);
    // A finger does not come down twice on the same point.
    now += 250;
    onceForTwo(next)(at(160, 540));
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('are one for a row, wherever the second lands: the page has moved to the next question', () => {
    const [first, second] = [jest.fn(), jest.fn()];
    onceForTwo(first, ANYWHERE)(at(180, 300));
    now += 250;
    onceForTwo(second, ANYWHERE)(at(180, 560));
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).not.toHaveBeenCalled();
    now += SECOND_TAP_MS;
    onceForTwo(second, ANYWHERE)(at(180, 560));
    expect(second).toHaveBeenCalledTimes(1);
  });

  it('are two for rows to tick, but not when the first answered the question before them', () => {
    const [answer, tick] = [jest.fn(), jest.fn()];
    onceForTwo(answer, ANYWHERE)(at(180, 300));
    now += SECOND_TAP_MS - 1;
    unlessSecond(tick)();
    expect(tick).not.toHaveBeenCalled();
    now += 1;
    unlessSecond(tick)();
    unlessSecond(tick)();
    expect(tick).toHaveBeenCalledTimes(2);
    now -= 5000;
    unlessSecond(tick)();
    expect(tick).toHaveBeenCalledTimes(3);
  });

  it('are two when the clock went back between them', () => {
    const save = jest.fn();
    onceForTwo(save)();
    now -= 5000;
    onceForTwo(save)();
    expect(save).toHaveBeenCalledTimes(2);
  });
});
