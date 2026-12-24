/** @jest-environment node */
import { playedPhone } from './played';

/** By this seed about as many kills fall before the server has stored something as after it. */
const SEED = '194';

describe('the kills while the app sends, on an iPhone that is played', () => {
  const { run, pathOf, relayPort } = playedPhone();
  /** Its app takes some time over all that it does, so that a signal finds it at work. */
  const onIPhone = (flows: readonly string[], fault = '', patience = '20000') =>
    run(['--iphone', 'iPhone 17', ...flows], fault, {
      FAKE_IPHONE: `${relayPort()}`,
      FAKE_RECEIPT_MS: '20',
      SYNC_SLOW_MS: '60',
      SYNC_PATIENCE_MS: patience,
      KILL_SEED: SEED,
      HOME: pathOf(),
    });

  it('leave every household there once, and nothing of it needs adb', () => {
    const flows = ['kill-during-request', 'kill-during-receipt-write'];
    const { status, summary, stdout, stderr, told } = onIPhone(flows);
    expect(stderr).toBe('');
    const [request = '', receipts = '', ...rest] = summary.split('\n');
    expect(request).toMatch(
      /^- kill-during-request: 9 kills .* \(seed 194\): \d before .* and \d after .* 0 lost, 0 doubled, and all sent at the end/,
    );
    expect(receipts).toMatch(
      /^- kill-during-receipt-write: 9 kills .* with \d+ to \d+ of its 20 kept, .* 0 lost, 0 doubled/,
    );
    expect(rest).toEqual(['']);
    expect(status).toBe(0);
    expect(stdout).toMatch(/\n0 of \d+ addresses were sent twice/);
    // Only what starts Maestro looks for an Android phone, on whichever machine it runs.
    const byDriver = told.filter(
      (line) => !/^(simctl|maestro|pm) |dev\.mobile\.maestro$/.test(line),
    );
    expect(byDriver).toEqual([]);
    // The fresh install has cleared whom it trusts. It is told again before the app is needed.
    const phone = told.filter((line) => line.startsWith('simctl'));
    expect(phone[0]).toBe(
      `simctl keychain iPhone 17 add-root-cert ${pathOf('server/authority.pem')}`,
    );
  }, 240_000);

  it.each<[string, string, RegExp]>([
    ['kill-during-request', 'loses one at a kill', /FAILED: kill 3 of seed 194: 99 households on/],
    ['kill-during-request', 'the button is dead', /FAILED: kill 1 of seed 194: not within 2 s: th/],
    ['kill-during-receipt-write', 'a byte changes', /FAILED: kill 3 of seed 194: 99 of 100 have/],
    ['kill-during-receipt-write', 'no address opens', /FAILED: self-check did not show/],
  ])(
    '%s fails with: %s',
    (name, fault, says) => {
      const { status, summary } = onIPhone([name], fault, '2000');
      expect(summary).toMatch(says);
      expect(status).toBe(1);
    },
    120_000,
  );

  it('do not hide an app that ended by itself behind a second try', () => {
    const lost = onIPhone(['kill-during-request'], 'no address opens', '2000');
    expect(lost.stdout).toMatch(/\n1 of 1 addresses were sent twice/);
    const crashed = onIPhone(['kill-during-request'], 'the app crashes', '2000');
    expect(crashed.stdout).toMatch(/\n0 of 1 addresses were sent twice/);
    expect(crashed.summary).toMatch(/FAILED: self-check did not show/);
    expect(crashed.status).toBe(1);
  }, 120_000);
});
