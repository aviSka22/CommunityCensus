/** @jest-environment node */
import { PhoneFolder } from '@/storage/node/phone';

import {
  answerFor,
  appOn,
  familyOf,
  fillPage,
  fillUpTo,
  openNewest,
  quiet,
  type App,
} from './testing';

const FAMILY = familyOf(1);

/** Dies at one step of the storage, counted from here. Says how many there were. */
function dying(phone: PhoneFolder, at: number): () => number {
  let step = -1;
  phone.fault = () => {
    step += 1;
    if (step === at) phone.kill();
  };
  return () => {
    phone.fault = () => undefined;
    return step + 1;
  };
}

const idOfHead = ({ flow }: App) => flow.state().persons[0]?.id ?? '';

/** The last field of a page: typed, and Next is pressed before the pause that writes it down. */
const LAST_FIELDS = {
  'a number corrected on the page of the family': {
    page: 'household' as const,
    before: ({ flow }: App) => fillPage(flow, FAMILY),
    type: ({ flow }: App) => flow.answer('mobile', '0111111111'),
    typed: ({ flow }: App) => flow.state().answers['mobile'],
  },
  'a number on the card of a person': {
    page: 'members' as const,
    before: (app: App) => answerFor(app.flow, idOfHead(app), FAMILY.people[0] ?? {}),
    type: (app: App) => app.flow.answer('own_mobile', '0111111111', idOfHead(app)),
    typed: ({ flow }: App) => flow.state().persons[0]?.answers['own_mobile'],
  },
};

it.each(Object.entries(LAST_FIELDS))(
  'a phone that dies as the form goes on stands at the next page only with %s',
  async (_what, { page, before, type, typed }) => {
    const prepared = new PhoneFolder();
    const app = await appOn(prepared);
    await fillUpTo(app, page, FAMILY);
    before(app);
    await quiet();
    await app.flow.close();

    const goneOnAt = async (at: number) => {
      const phone = prepared.twin();
      const now = await appOn(phone);
      await openNewest(now.flow);
      const steps = dying(phone, at);
      type(now);
      void now.flow.next();
      await quiet();
      const taken = steps();
      const again = await appOn(phone);
      await openNewest(again.flow);
      return { taken, page: again.flow.state().page, typed: typed(again) };
    };
    const whole = await goneOnAt(Infinity);
    expect(whole).toMatchObject({ typed: '0111111111' });
    expect(whole.page).not.toBe(page);
    const lost: unknown[] = [];
    for (let at = 0; at < whole.taken; at += 1) {
      const ended = await goneOnAt(at);
      if (ended.page !== page && ended.typed !== whole.typed) lost.push([at, ended]);
    }
    expect(lost).toEqual([]);
  },
);
