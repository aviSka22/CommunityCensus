/** @jest-environment node */
import { readStatus, writeStatus } from '@/services/record-store/phone-status';
import { killedAtEachStep, rowsIn } from '@/services/record-store/testing';
import { STEPS } from '@/storage/migrations/steps';
import { PhoneFolder } from '@/storage/node/phone';

import { noteLostTrimmed } from './checkin-markers';
import { answerWith, newId, openToCheckIn } from './checkin-testing';
import { applyEventsAck, eventsToTell, makeEvents, type PhoneEvent } from './events-out';

const DAY_MS = 24 * 60 * 60 * 1000;
type App = Awaited<ReturnType<typeof openToCheckIn>>;

const count = ({ file }: App, failed: number) =>
  file.write((to) => writeStatus(to, 'failed_receipts', String(failed)));
const make = ({ file }: App, beside: readonly PhoneEvent[] = []) =>
  file.write((to) => makeEvents(to, { newId, now: file.now(), beside }));
const toTell = ({ member }: App, most = 50) => eventsToTell(member.database, most);
const passed = (app: App, days: number) =>
  void (app.clock.time = new Date(app.clock.time.getTime() + days * DAY_MS));

describe('events-once: receipts that failed', () => {
  it('are told by their number under one ID until the server has it, and then never again', async () => {
    const app = await openToCheckIn();
    await count(app, 3);
    await make(app);
    const [event, ...more] = await toTell(app);
    expect(more).toEqual([]);
    expect(event).toMatchObject({ kind: 'failed_receipts', detail: { count: 3 } });
    // The answers to four reports are lost.
    for (let time = 0; time < 4; time += 1) {
      await make(app);
      expect(await toTell(app)).toEqual([event]);
    }
    await app.hear({ events_ack: [event?.event_id ?? ''] });
    expect(await toTell(app)).toEqual([]);
    expect((await app.status())['failed_receipts']).toBe('0');
    await make(app);
    expect(await toTell(app)).toEqual([]);
  });

  it('that come after a report was made are counted for the next one', async () => {
    const app = await openToCheckIn();
    await count(app, 2);
    await make(app);
    await count(app, 1);
    await make(app);
    expect((await toTell(app)).map(({ detail }) => detail)).toEqual([{ count: 2 }, { count: 1 }]);
  });

  it('are counted or told, and never both or neither, wherever the app is ended', async () => {
    const phone = new PhoneFolder();
    await count(await openToCheckIn(phone), 3);
    const times = await killedAtEachStep(phone, openToCheckIn, make, async (left) => {
      const app = await openToCheckIn(left);
      const counted = Number(await readStatus(app.member.database, 'failed_receipts'));
      const told = (await toTell(app)).map(({ detail }) => (detail as { count: number }).count);
      expect([counted, told]).toEqual(counted === 0 ? [0, [3]] : [3, []]);
    });
    expect(times).toBeGreaterThan(3);
  });
});

it('names the households that a restore lost and this phone had trimmed, 500 in one event', async () => {
  const app = await openToCheckIn();
  const ids = Array.from({ length: 1200 }, () => newId());
  await app.file.write((to) => noteLostTrimmed(to, ids.slice(0, 700)));
  await app.file.write((to) => noteLostTrimmed(to, ids.slice(600)));
  await make(app);
  const events = await toTell(app);
  expect(events.map(({ kind }) => kind)).toEqual(Array(3).fill('trimmed_above_floor'));
  const named = events.map(({ detail }) => (detail as { record_ids: string[] }).record_ids);
  expect(named.map(({ length }) => length)).toEqual([500, 500, 200]);
  expect(named.flat()).toEqual(ids);
  expect((await app.status())['trimmed_above_floor']).toBe('');
});

it('tells of a file that was set aside once, however often the phone says it', async () => {
  const app = await openToCheckIn();
  const event = {
    ...{ event_id: newId(), kind: 'store_event' as const },
    detail: { reason: 'key_absent' as const, file_no: 1 },
  };
  await make(app, [event]);
  await make(app, [event]);
  expect(await toTell(app)).toEqual([event]);
  await app.hear({ events_ack: [event.event_id] });
  // The phone may not have written down beside the file that it was told.
  await make(app, [event]);
  expect(await toTell(app)).toEqual([]);
});

it('tells the oldest first, and what has no room the next time', async () => {
  const app = await openToCheckIn();
  for (let day = 1; day <= 60; day += 1) {
    await count(app, day);
    await make(app);
    passed(app, 1);
  }
  const told = await toTell(app);
  expect(told.map(({ detail }) => (detail as { count: number }).count)).toEqual(
    Array.from({ length: 50 }, (_, at) => at + 1),
  );
  await app.hear({ events_ack: told.map(({ event_id }) => event_id) });
  expect(await toTell(app)).toHaveLength(10);
});

describe('after the server was put back to an earlier day', () => {
  /** Acknowledged nine, three and no days ago, and one that never was. */
  async function withFour() {
    const app = await openToCheckIn();
    const acknowledged = async (failed: number) => {
      await count(app, failed);
      await make(app);
      await app.hear({ events_ack: (await toTell(app)).map(({ event_id }) => event_id) });
    };
    await acknowledged(1);
    passed(app, 6);
    await acknowledged(2);
    passed(app, 3);
    await acknowledged(3);
    await count(app, 4);
    await make(app);
    return app;
  }
  const counts = async (app: App) =>
    (await toTell(app)).map(({ detail }) => (detail as { count: number }).count);
  /** What the instruction does before this part of the answer, in the same transaction. */
  const raised = ({ file, member }: App, events_ack: string[] = []) =>
    file.write(async (to) => {
      await writeStatus(to, 'ledger_epoch', '2');
      await applyEventsAck(to, {
        ...{ answer: answerWith({ events_ack }), keys: new Map(), structure: member.structure },
        ...{ now: file.now(), epochBefore: 1, changed: () => undefined },
      });
    });

  it('what it had is told again where it can have lost it, and what is older is gone', async () => {
    const app = await withFour();
    expect(await counts(app)).toEqual([4]);
    await raised(app);
    expect(await counts(app)).toEqual([2, 3, 4]);
    expect(await rowsIn(app.member, 'phone_event_out')).toHaveLength(3);
  });

  it('but not what it has said in this very answer that it has', async () => {
    const app = await withFour();
    const [open] = await toTell(app);
    await raised(app, [open?.event_id ?? '']);
    expect(await counts(app)).toEqual([2, 3]);
  });

  it('and with no such word nothing is told again', async () => {
    const app = await withFour();
    await app.hear({});
    expect(await counts(app)).toEqual([4]);
  });
});

it('keeps what the server never acknowledged, however old it is', async () => {
  const app = await openToCheckIn();
  await count(app, 1);
  await make(app);
  passed(app, 400);
  await app.hear({});
  expect(await toTell(app)).toHaveLength(1);
});

it('a file from before the check-in is left without events, and keeps its count', async () => {
  const app = await openToCheckIn(undefined, { steps: STEPS.slice(0, 6) });
  await count(app, 3);
  await app.hear({ events_ack: [newId()] });
  expect((await app.status())['failed_receipts']).toBe('3');
});
