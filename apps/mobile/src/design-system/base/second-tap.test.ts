/** @jest-environment node */
import { onceForTwo, SECOND_TAP_MS } from './second-tap';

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

  it('are two when the clock went back between them', () => {
    const save = jest.fn();
    onceForTwo(save)();
    now -= 5000;
    onceForTwo(save)();
    expect(save).toHaveBeenCalledTimes(2);
  });
});
