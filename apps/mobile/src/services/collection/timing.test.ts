/** @jest-environment node */
import { createTiming, median } from './timing';

function clocked() {
  let now = 0;
  return { timing: createTiming(() => now), pass: (ms: number) => (now += ms) };
}

describe('the three timing marks', () => {
  it('measure from the tap to the screen, and hold a name and milliseconds', () => {
    const { timing, pass } = clocked();
    timing.begin('add_household');
    pass(412.4);
    timing.drawn();
    timing.begin('step');
    pass(90);
    timing.drawn();
    // The screen is drawn again without a tap.
    pass(5000);
    timing.drawn();
    expect(timing.taken()).toEqual({ add_household: [412], step: [90], save: [] });
  });

  it('leave out what led nowhere, and keep the newest hundred', () => {
    const { timing, pass } = clocked();
    timing.begin('save');
    timing.forget();
    timing.drawn();
    expect(timing.taken().save).toEqual([]);
    for (let time = 1; time <= 130; time += 1) {
      timing.begin('save');
      pass(time);
      timing.drawn();
    }
    expect(timing.taken().save).toHaveLength(100);
    expect(timing.taken().save[0]).toBe(31);
  });

  it.each([
    [[], null],
    [[7], 7],
    [[9, 1, 5], 5],
    [[10, 2, 4, 100], 7],
  ])('the median of %j is %s', (taken, middle) => {
    expect(median(taken)).toBe(middle);
  });
});
