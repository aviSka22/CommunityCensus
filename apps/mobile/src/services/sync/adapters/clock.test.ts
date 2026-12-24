/** @jest-environment node */
import { phoneClock } from './clock';

afterEach(() => {
  jest.useRealTimers();
});

it('goes by the time that has gone by, whatever is done to the clock of the phone', () => {
  jest.useFakeTimers({ now: new Date('2027-03-08T06:00:00Z') });
  const from = phoneClock.elapsed();
  jest.advanceTimersByTime(5000);
  expect(phoneClock.now()).toEqual(new Date('2027-03-08T06:00:05Z'));
  expect(phoneClock.elapsed() - from).toBe(5000);
  jest.setSystemTime(new Date('2024-01-01T00:00:00Z'));
  expect(phoneClock.now()).toEqual(new Date('2024-01-01T00:00:00Z'));
  expect(phoneClock.elapsed() - from).toBe(5000);
});

it('calls back once at the time asked for, and never where it was called off', () => {
  jest.useFakeTimers();
  const act = jest.fn();
  const calledOff = jest.fn();
  phoneClock.after(30_000, act);
  phoneClock.after(30_000, calledOff)();
  jest.advanceTimersByTime(29_999);
  expect(act).not.toHaveBeenCalled();
  jest.advanceTimersByTime(60_000);
  expect(act).toHaveBeenCalledTimes(1);
  expect(calledOff).not.toHaveBeenCalled();
});
