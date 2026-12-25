/** @jest-environment node */
import { existsSync } from 'node:fs';

import { playedPhone } from './played';

const QUICK = { SYNC_MANY: '40' };

describe('the flows of S17, with a phone and a server that are played', () => {
  const { run, pathOf } = playedPhone();

  it('go through, and tell what they found', () => {
    const flows = ['migration-with-200', 'secure-and-trim'];
    const { status, told, summary, stderr } = run(flows, '', QUICK);
    expect(stderr).toBe('');
    expect(summary.split('\n')).toEqual([
      expect.stringMatching(
        /^- migration-with-200: with 40 households in it, 20 of them waiting, .* back 6 to 5, .*: 40 of 40 had their right bytes, all stood as before, and the 20 went \(\d+ s\)$/,
      ),
      expect.stringMatching(
        /^- secure-and-trim: 60 households were .*; after 7 days by the server's clock 60 of 60 were let go, the file is 111 KB smaller, .*; 20 of 20 that came afterwards were saved and sent \(\d+ s\)$/,
      ),
      '',
    ]);
    expect(status).toBe(0);
    // The second one goes on with the file that the first one has changed.
    expect(told.filter((line) => line === 'maestro fresh')).toHaveLength(1);
  }, 120_000);

  it.each<[string, string, RegExp]>([
    ['migration-with-200', 'loses one in the change', /FAILED: 39 households on the phone, not 40/],
    ['migration-with-200', 'the change fails', /FAILED: the file .* the start it was 5 to 6 /],
    [
      'migration-with-200',
      'forgets a receipt in the change',
      /FAILED: 21 wait and 19 are received/,
    ],
    ['secure-and-trim', 'nobody may be root', /FAILED: Command failed: adb shell su root /],
    ['secure-and-trim', 'believes no marker', /FAILED: with a marker over .* 0 of 20 are secured/],
    [
      'secure-and-trim',
      'lets go a day too soon',
      /FAILED: 6 days later, 0 of 20 are secured and 2/,
    ],
    [
      'secure-and-trim',
      'never lets go',
      /FAILED: 7 days later, 20 of 20 are secured and 0 are let/,
    ],
    ['secure-and-trim', 'forgets what it let go', /FAILED: 0 households on the phone, not 20/],
    [
      'secure-and-trim',
      'leaves the details',
      /FAILED: 20 were let go, and the file is only -2000 /,
    ],
    ['secure-and-trim', 'forgets one', /FAILED: 20 received on the phone, 19 on the server/],
  ])(
    '%s fails with: %s',
    (name, fault, says) => {
      const { status, summary } = run([name], fault, { ...QUICK, SYNC_PATIENCE_MS: '2000' });
      expect(summary).toMatch(says);
      expect(status).toBe(1);
      expect(existsSync(pathOf('out', `${name}.png`))).toBe(true);
    },
    60_000,
  );
});
