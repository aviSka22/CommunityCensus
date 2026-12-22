/** @jest-environment node */
import { createAppOpen } from './app-open';

/** The one text outlives the app. Each `start` is a new process. */
function phone(text = '') {
  const kept = {
    text,
    read: () => kept.text,
    write(next: string) {
      kept.text = next;
    },
  };
  const start = (took: number | null) => createAppOpen({ sinceStart: () => took, kept });
  return { kept, start };
}

describe('the time from the start of the app to Home', () => {
  it('is taken once for each start, and outlives the app', () => {
    const { start } = phone();
    const first = start(1840.4);
    expect(first.taken()).toEqual([]);
    first.drawn();
    first.drawn();
    expect(first.taken()).toEqual([1840]);
    start(2100).drawn();
    expect(start(1).taken()).toEqual([1840, 2100]);
  });

  it('is kept for the last ten starts', () => {
    const { start } = phone();
    for (let one = 1; one <= 12; one += 1) start(one).drawn();
    expect(start(0).taken()).toEqual([3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });

  it('is not taken where another page came first, or the phone cannot say', () => {
    const { start, kept } = phone();
    const app = start(9000);
    app.passOver();
    app.drawn();
    start(null).drawn();
    expect(kept.text).toBe('');
  });

  it.each(['', 'nothing', '{"open":1}', '[1,"two"]', '[1.5]'])(
    'begins anew where the text says %j',
    (text) => {
      const { start } = phone(text);
      const app = start(700);
      expect(app.taken()).toEqual([]);
      app.drawn();
      expect(app.taken()).toEqual([700]);
    },
  );

  it('stops nothing where the phone cannot write', () => {
    const { start, kept } = phone('[500]');
    kept.write = () => {
      throw new Error('no space');
    };
    const app = start(700);
    app.drawn();
    expect(app.taken()).toEqual([500]);
  });
});
