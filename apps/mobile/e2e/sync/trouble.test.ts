/** @jest-environment node */
import { existsSync } from 'node:fs';

import { keptOfTheLast, type Both } from './holdings';
import { playedPhone } from './played';

it('tells how many receipts of the last request a kill has left', () => {
  const both = (received: number) => ({ phone: { received } }) as Both;
  expect(keptOfTheLast(both(35), both(35))).toBe(0);
  expect(keptOfTheLast(both(35), both(42))).toBe(7);
  expect(keptOfTheLast(both(35), both(55))).toBe(0);
  expect(keptOfTheLast(both(35), both(62))).toBe(7);
});

const FLOWS = [
  'storage-full-on-receipt',
  'migration-failure',
  'clock-jump',
  'newer-schema',
  'kill-during-request',
  'kill-during-receipt-write',
  'shared-phone',
];
/** The played phone answers in milliseconds, and nothing on it takes its time. */
const QUICK = { SYNC_FULL_MS: '100', SYNC_CLOSED_MS: '200' };

describe('the flows of S16, with a phone and a server that are played', () => {
  const { run, pathOf } = playedPhone();

  it('go through, and tell what they found', () => {
    const { status, told, summary, stderr } = run(FLOWS, '', QUICK);
    expect(stderr).toBe('');
    expect(summary.split('\n')).toEqual([
      expect.stringMatching(/^- storage-full-on-receipt: 20 households were stored by the server/),
      expect.stringMatching(/^- migration-failure: with the member's file marked 6 to 5 the cha/),
      expect.stringMatching(/^- clock-jump: with the clock set a day back, three years back, th/),
      expect.stringMatching(/^- newer-schema: with the member's file marked 6 to 7 .* 20 of 20 w/),
      expect.stringMatching(
        /^- kill-during-request: 9 kills while a request was on its way \(seed 9\): \d+ before .* 0 lost, 0 doubled, and all sent at the end \(\d+ s\)$/,
      ),
      expect.stringMatching(
        /^- kill-during-receipt-write: 9 kills while the receipts .* with \d+ to \d+ of its 20 kept, .* 0 lost, 0 doubled/,
      ),
      expect.stringMatching(/^- shared-phone: the 20 households of the first member went once t/),
      '',
    ]);
    expect(status).toBe(0);
    // After the last jump the clock goes by the network again.
    const clock = told.filter((line) => line.startsWith('settings put global auto_time'));
    expect(clock.at(-1)).toBe('settings put global auto_time 1');
    // Two fresh installs: at first, and for the phone that two members share.
    expect(told.filter((line) => line === 'maestro fresh')).toHaveLength(2);
  }, 240_000);

  it('goes on with the next one where the phone went away in the middle of one', () => {
    const { status, summary, stdout } = run(
      ['newer-schema', 'migration-failure'],
      'the phone goes away',
      QUICK,
    );
    expect(summary).toMatch(/^- newer-schema: FAILED: Command failed: adb shell su root /);
    expect(summary).toMatch(/\n- migration-failure: with the member's file marked 6 to 5 /);
    expect(stdout).toContain('the phone could not be asked: ');
    expect(status).toBe(1);
  }, 120_000);

  it.each<[string, string, RegExp]>([
    [
      'kill-during-request',
      'dies early',
      /FAILED: seed 9: no kill fell after the server had stored the households/,
    ],
    ['kill-during-request', 'the button is dead', /FAILED: only 0 of 27 kills fell while a requ/],
    ['kill-during-request', 'loses one at a kill', /FAILED: kill 3 of seed 9: 99 households on t/],
    ['kill-during-request', 'stored twice', /FAILED: kill \d+ of seed 9: .* stands 2 times in h/],
    ['kill-during-receipt-write', 'dies early', /FAILED: only 0 of 27 kills fell while the rec/],
    ['kill-during-receipt-write', 'a byte changes', /FAILED: kill 3 of seed 9: 99 of 100 have t/],
    ['kill-during-receipt-write', 'forgets one', /FAILED: .*received on the phone, \d+ on the s/],
    ['clock-jump', 'nobody may be root', /FAILED: a day back: Command failed: adb shell su root /],
    ['clock-jump', 'the clock stays', /FAILED: a day back: the phone's clock is -?0\.0 days off, /],
    ['clock-jump', 'any date will do', /FAILED: three years back: with such a date the run was: a/],
    ['clock-jump', 'blames the network', /FAILED: three years back: with such a date the run wa/],
    ['clock-jump', 'says nothing of the date', /FAILED: three years back: not within 2 s: the p/],
    ['clock-jump', 'forgets one', /FAILED: a day back: \d+ received on the phone, \d+ on the ser/],
    ['storage-full-on-receipt', 'the storage is never full', /FAILED: the storage before and af/],
    ['storage-full-on-receipt', 'the tap goes nowhere', /FAILED: nothing was sent while the pho/],
    ['storage-full-on-receipt', 'keeps a receipt somehow', /FAILED: 20 receipts were kept on a/],
    ['newer-schema', 'writes in a newer file', /FAILED: the app wrote in a file that is newer t/],
    ['newer-schema', 'asks beside a newer file', /FAILED: the app asked the server \d+ times be/],
    ['newer-schema', 'says nothing of a newer file', /FAILED: not within 2 s: the page says "Th/],
    ['newer-schema', 'the copy is not put back', /FAILED: Sync now could not be pressed/],
    ['migration-failure', 'loses one in the change', /FAILED: 19 households on the phone, not 2/],
    ['migration-failure', 'the change comes to its end', /FAILED: the file was marked 6 to 5, a/],
    ['shared-phone', 'forgets the member before', /FAILED: not within 2 s: the households of th/],
    ['shared-phone', 'goes in the wrong name', /FAILED: the server: 20 stored, 0 held; /],
  ])(
    '%s fails with: %s',
    (name, fault, says) => {
      const { status, summary } = run([name], fault, { ...QUICK, SYNC_PATIENCE_MS: '2000' });
      expect(summary).toMatch(says);
      expect(status).toBe(1);
      expect(existsSync(pathOf('out', `${name}.png`))).toBe(true);
    },
    120_000,
  );
});
