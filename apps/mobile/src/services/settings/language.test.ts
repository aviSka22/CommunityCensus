/** @jest-environment node */
import { NoAnswer } from '@/network/errors';
import type { Ending } from '@/services/record-store/sending';
import type { SyncEvent } from '@/services/sync/events';

import { createLanguageToServer, onContact } from './language';

const turn = () => new Promise((resolve) => setImmediate(resolve));

/** A phone, its member and a server that answers when the test says so. */
function start() {
  const phone = { language: 'kn' as 'kn' | 'en', isUnsent: false, member: 'anna' as string | null };
  const asked: string[] = [];
  const waiting: { answer: () => void; fail: () => void }[] = [];
  const toServer = createLanguageToServer({
    chosen: () => phone,
    markSent: () => (phone.isUnsent = false),
    memberId: () => phone.member,
    send(member, language) {
      asked.push(`${member}: ${language}`);
      return new Promise<void>((answer, refuse) =>
        waiting.push({ answer, fail: () => refuse(new NoAnswer('out_of_reach')) }),
      );
    },
  });
  const choose = (language: 'kn' | 'en') => {
    Object.assign(phone, { language, isUnsent: true });
    return toServer.send();
  };
  return { phone, asked, waiting, toServer, choose };
}

describe('the language of the member at the server', () => {
  it('is told once, in the name of the member, and is then no more to be sent', async () => {
    const { phone, asked, waiting, toServer, choose } = start();
    const told = choose('en');
    expect(asked).toEqual(['anna: en']);
    expect(phone.isUnsent).toBe(true);
    waiting[0]?.answer();
    await told;
    expect(phone.isUnsent).toBe(false);
    await toServer.send();
    expect(asked).toHaveLength(1);
  });

  it('is asked for by nothing while no choice waits or nobody is signed in', async () => {
    const { phone, asked, toServer, choose } = start();
    await toServer.send();
    phone.member = null;
    await choose('en');
    expect(asked).toEqual([]);
    expect(phone.isUnsent).toBe(true);
  });

  it('waits for the next contact when no answer came, and goes to who is signed in then', async () => {
    const { phone, asked, waiting, toServer, choose } = start();
    const told = choose('en');
    waiting[0]?.fail();
    await told;
    expect(phone.isUnsent).toBe(true);
    // It is not tried again by itself.
    await turn();
    expect(asked).toHaveLength(1);
    phone.member = 'bina';
    void toServer.send();
    expect(asked).toEqual(['anna: en', 'bina: en']);
    waiting[1]?.answer();
    await turn();
    expect(phone.isUnsent).toBe(false);
  });

  it('is the last one that was chosen, with one request at a time', async () => {
    const { phone, asked, waiting, choose } = start();
    void choose('en');
    void choose('kn');
    void choose('en');
    void choose('kn');
    expect(asked).toEqual(['anna: en']);
    waiting[0]?.answer();
    await turn();
    // The server holds English, and the phone speaks Kannada.
    expect(phone.isUnsent).toBe(true);
    expect(asked).toEqual(['anna: en', 'anna: kn']);
    waiting[1]?.answer();
    await turn();
    expect(phone.isUnsent).toBe(false);
    expect(asked).toHaveLength(2);
  });
});

describe('the next contact', () => {
  const counts = { received: 0, held: 0, failedChecks: 0, stayed: 0 };
  const over = (result: Ending): SyncEvent => ({ kind: 'run_finished', result, counts });

  function follow() {
    const listeners = new Set<(event: SyncEvent | null) => void>();
    const heard = jest.fn();
    const subscribe = (listener: (event: SyncEvent | null) => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    };
    const stop = onContact({ subscribe }, heard);
    const tell = (event: SyncEvent | null) => listeners.forEach((listener) => listener(event));
    return { heard, stop, tell };
  }

  it('is each run that is over, also one that had nothing to send', () => {
    const { heard, stop, tell } = follow();
    tell({ kind: 'run_started', trigger: 'opened' });
    tell({ kind: 'record_changed', recordIds: ['r1'] });
    tell(null);
    expect(heard).not.toHaveBeenCalled();
    tell(over('all_sent'));
    tell(over('some_left'));
    expect(heard).toHaveBeenCalledTimes(2);
    stop();
    tell(over('all_sent'));
    expect(heard).toHaveBeenCalledTimes(2);
  });

  it('is no run after which the server cannot be asked', () => {
    const { heard, tell } = follow();
    for (const result of ['failed', 'sign_in_needed', 'certificate_date'] as const) {
      tell(over(result));
    }
    expect(heard).not.toHaveBeenCalled();
  });
});
