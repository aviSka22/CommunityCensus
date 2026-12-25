/** @jest-environment node */
import { NoAnswer } from '@/network/errors';

import { createLanguageToServer } from './language';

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
