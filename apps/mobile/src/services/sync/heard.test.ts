/** @jest-environment node */
import { openToCheckIn } from './checkin-testing';

const FIRST = '2027-03-08T06:12:49.120000Z';
const LATER = '2027-03-09T06:00:00.000000Z';

it('says when the server was heard, by its clock and by that of the phone', async () => {
  const { hear, status, clock } = await openToCheckIn();
  await hear({ min_collect_build: 57, min_collect_now: true });
  expect(await status()).toMatchObject({
    ...{ server_time: FIRST, server_time_at_phone: '2027-03-08T06:12:50Z' },
    ...{ last_contact_at: '2027-03-08T06:12:50Z' },
    ...{ min_collect_build: '57', min_collect_now: 'true' },
  });
  clock.time = new Date('2027-03-09T06:00:20Z');
  await hear({ server_time: LATER, min_collect_build: 0, min_collect_now: false });
  expect(await status()).toMatchObject({
    ...{ server_time: LATER, server_time_at_phone: '2027-03-09T06:00:20Z' },
    ...{ last_contact_at: '2027-03-09T06:00:20Z' },
    ...{ min_collect_build: '0', min_collect_now: 'false' },
  });
});

it('the time of the server never goes back, whatever the clock of the phone says', async () => {
  const { hear, status, clock } = await openToCheckIn();
  await hear({ server_time: LATER });
  clock.time = new Date('2027-01-01T00:00:00Z');
  await hear({ server_time: FIRST });
  expect(await status()).toMatchObject({
    ...{ server_time: LATER, server_time_at_phone: '2027-03-08T06:12:50Z' },
    last_contact_at: '2027-01-01T00:00:00Z',
  });
});

it('of what was not told, as on the upload credential, the last word stays', async () => {
  const { hear, status } = await openToCheckIn();
  await hear({ min_collect_build: 57, min_collect_now: true });
  await hear({});
  expect(await status()).toMatchObject({ min_collect_build: '57', min_collect_now: 'true' });
});

it('report-counter: the phone counts on above the report that the server keeps', async () => {
  const { hear, status } = await openToCheckIn();
  await hear({ report_counter: 41 });
  expect((await status())['report_counter']).toBe('41');
  await hear({ report_counter: 7 });
  expect((await status())['report_counter']).toBe('41');
});
