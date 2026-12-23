/** @jest-environment node */
import { ranFor } from './said';

describe('how long two taps took', () => {
  const ended = [
    'Events injected: 6',
    '## Network stats: elapsed time=1046ms (0ms mobile, 0ms wifi, 1046ms not connected)',
  ];

  it('is read from the last words of the phone', () => {
    expect(ranFor(ended.join('\n'))).toBe(1046);
  });

  it.each([
    ['a tap went nowhere', ['    // Injection Failed', ...ended]],
    ['the phone may not tap', ['** Error: SecurityException while injecting event.', ...ended]],
    ['it was stopped', ['** Monkey aborted due to error.', ...ended]],
    ['the program is not there', ['/system/bin/sh: monkey: inaccessible or not found']],
  ])('is unknown where %s', (_what, said) => {
    expect(ranFor(said.join('\n'))).toBeNull();
  });
});
