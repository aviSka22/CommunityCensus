import { act, renderHook } from '@testing-library/react-native';

import type { SyncEvent } from '@/services/sync/events';

import { useEntries, type EntriesRead } from './index';

/** What the hook uses of a member's store. */
class MemberStore {
  waiting: Promise<number>;
  private readonly listeners = new Set<(what: 'records' | 'drafts') => void>();
  constructor(waiting: number | Promise<number>) {
    this.waiting = Promise.resolve(waiting);
  }
  readonly countWaiting = () => this.waiting;
  readonly subscribe = (listener: (what: 'records' | 'drafts') => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  tell(what: 'records' | 'drafts') {
    this.listeners.forEach((listener) => listener(what));
  }
}

let mockStore: MemberStore | null = null;
const mockOfEngine = new Set<(event: SyncEvent | null) => void>();
jest.mock('@/services/local-store', () => ({
  localStore: { records: () => mockStore, keptWaiting: () => 0, othersWaiting: () => 0 },
  useLocalStore: () => mockStore,
}));
jest.mock('@/services/sending', () => ({
  engine: {
    subscribe(listener: (event: SyncEvent | null) => void) {
      mockOfEngine.add(listener);
      return () => mockOfEngine.delete(listener);
    },
  },
}));
/** The engine tells of itself. */
const engineSays = (event: SyncEvent | null) =>
  act(async () => mockOfEngine.forEach((listener) => listener(event)));
const RUN_IS_OVER: SyncEvent = {
  kind: 'run_finished',
  result: 'all_sent',
  counts: { received: 0, held: 0, failedChecks: 0, stayed: 0 },
};

const look = jest.fn((entries: EntriesRead) => entries.waiting());
const useCount = () => useEntries(look);
const use = () => renderHook(useCount);
type Hook = Awaited<ReturnType<typeof use>>;
/** What the page shows. */
const shown = ({ result }: Pick<Hook, 'result'>) => {
  const { readAgain, ...now } = result.current;
  return now;
};
const ready = (read: number) => ({ state: 'ready', read });

/** A number that comes when the phone has got round to it. */
function late(waiting: number) {
  let arrive = (): void => undefined;
  const number = new Promise<number>((resolve) => (arrive = () => resolve(waiting)));
  return { number, arrive: () => act(async () => arrive()) };
}

beforeEach(() => {
  look.mockClear();
  mockStore = new MemberStore(3);
});

describe('what a page shows of the households', () => {
  it('is read again when one is saved, changed or sent, and not while a form is written', async () => {
    const store = new MemberStore(3);
    mockStore = store;
    const page = await use();
    expect(shown(page)).toEqual(ready(3));
    store.waiting = Promise.resolve(4);
    await act(async () => store.tell('drafts'));
    expect(look).toHaveBeenCalledTimes(1);
    await act(async () => store.tell('records'));
    expect(shown(page)).toEqual(ready(4));
    await page.unmount();
    store.tell('records');
    expect(look).toHaveBeenCalledTimes(2);
  });

  it('is read again at the end of each run, for what went from files that are not open', async () => {
    const store = new MemberStore(3);
    mockStore = store;
    const page = await use();
    store.waiting = Promise.resolve(0);
    await engineSays({ kind: 'run_started', trigger: 'opened' });
    await engineSays(null);
    expect(shown(page)).toEqual(ready(3));
    expect(look).toHaveBeenCalledTimes(1);
    await engineSays(RUN_IS_OVER);
    expect(shown(page)).toEqual(ready(0));
    await page.unmount();
    expect(mockOfEngine.size).toBe(0);
  });

  it('is never that of the member before, however late theirs or the own comes', async () => {
    const page = await use();
    const annas = mockStore;
    const [before, after] = [late(3), late(3)];
    for (const { number } of [before, after]) {
      if (annas !== null) annas.waiting = number;
      await act(async () => annas?.tell('records'));
    }
    expect(shown(page)).toEqual(ready(3));

    const ofBina = late(0);
    mockStore = new MemberStore(ofBina.number);
    await page.rerender(undefined);
    expect(shown(page)).toEqual({ state: 'loading' });
    await before.arrive();
    expect(shown(page)).toEqual({ state: 'loading' });
    await ofBina.arrive();
    expect(shown(page)).toEqual(ready(0));
    // Nor does it take the place of what is there by then.
    await after.arrive();
    expect(shown(page)).toEqual(ready(0));
  });

  it('is never that of the chip before, which has more of them and comes later', async () => {
    const [ofAll, ofOne] = [late(15), late(2)];
    const looks = { all: () => ofAll.number, one: () => ofOne.number };
    const page = await renderHook(
      ({ chip }: { readonly chip: keyof typeof looks }) => useEntries(looks[chip]),
      { initialProps: { chip: 'all' } },
    );
    await page.rerender({ chip: 'one' });
    await ofOne.arrive();
    expect(shown(page)).toEqual(ready(2));
    await ofAll.arrive();
    expect(shown(page)).toEqual(ready(2));
    // Until the newer one is there, the older one is better than none.
    const [first, second] = [late(3), late(4)];
    const inTurn = [first, second].map(
      ({ number }) =>
        () =>
          number,
    );
    const again = await renderHook(({ at }: { readonly at: number }) => useEntries(inTurn[at]!), {
      initialProps: { at: 0 },
    });
    await again.rerender({ at: 1 });
    await first.arrive();
    expect(shown(again)).toEqual(ready(3));
    await second.arrive();
    expect(shown(again)).toEqual(ready(4));
  });

  it('waits while another page covers this one, and is read once that is gone', async () => {
    const store = new MemberStore(3);
    mockStore = store;
    const page = await renderHook(
      ({ isInFront }: { readonly isInFront: boolean }) => useEntries(look, isInFront),
      { initialProps: { isInFront: true } },
    );
    await page.rerender({ isInFront: false });
    store.waiting = Promise.resolve(4);
    await act(async () => store.tell('records'));
    await engineSays(RUN_IS_OVER);
    expect(look).toHaveBeenCalledTimes(1);
    expect(shown(page)).toEqual(ready(3));
    await page.rerender({ isInFront: true });
    expect(look).toHaveBeenCalledTimes(2);
    expect(shown(page)).toEqual(ready(4));
  });

  it('is an error where it cannot be read, until it can', async () => {
    const store = new MemberStore(3);
    store.waiting = Promise.reject(new Error('disk I/O error'));
    mockStore = store;
    const page = await use();
    expect(shown(page)).toEqual({ state: 'error' });
    store.waiting = Promise.resolve(3);
    await act(async () => page.result.current.readAgain());
    expect(shown(page)).toEqual(ready(3));
  });

  it('is an error where nobody is signed in', async () => {
    mockStore = null;
    expect(shown(await use())).toEqual({ state: 'error' });
    expect(look).not.toHaveBeenCalled();
  });
});
