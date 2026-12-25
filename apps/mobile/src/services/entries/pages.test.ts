import { lastAnswerOf, readHome, readSyncDetails } from './pages';
import type { EntriesRead } from './read';

const NO_COUNT = { draft: 0, on_this_phone: 0, sent: 0, needs_attention: 0 };
const never = () => Promise.reject(new Error('This page does not ask for it.'));
const reading = (change: Partial<EntriesRead>): EntriesRead => ({
  waiting: () => Promise.resolve(0),
  oldestWaitingAt: never,
  counts: () => Promise.resolve(NO_COUNT),
  own: () => Promise.resolve(0),
  page: never,
  waitingRecords: () => Promise.resolve([]),
  lastSyncAt: () => Promise.resolve(null),
  othersWaiting: () => 0,
  ...change,
});

it('Home is given numbers and a time, and nothing by which a family could be known', async () => {
  const read = reading({
    own: () => Promise.resolve(42),
    waiting: () => Promise.resolve(3),
    counts: () => Promise.resolve({ ...NO_COUNT, sent: 37, needs_attention: 2 }),
    lastSyncAt: () => Promise.resolve('2027-03-08T06:12:49.120000Z'),
    othersWaiting: () => 5,
  });
  expect(await readHome(read)).toEqual({
    ...{ own: 42, waiting: 3, needAttention: 2, othersWaiting: 5 },
    lastSyncAt: '2027-03-08T06:12:49.120000Z',
  });
});

it('Sync details says how many of those that wait stand in no list', async () => {
  const one = { id: 'r1' } as Awaited<ReturnType<EntriesRead['waitingRecords']>>[number];
  const details = (waiting: number, listed: number) =>
    readSyncDetails(
      reading({
        waiting: () => Promise.resolve(waiting),
        waitingRecords: () => Promise.resolve(Array.from({ length: listed }, () => one)),
      }),
    );
  expect(await details(3, 3)).toMatchObject({ waiting: 3, kept: 0 });
  expect(await details(5, 3)).toMatchObject({ waiting: 5, kept: 2 });
  // One went while they were read.
  expect(await details(2, 3)).toMatchObject({ waiting: 2, kept: 0 });
});

it.each([
  ['no_answer', ['out_of_reach', 'too_slow', 'unreadable']],
  ['busy', ['busy']],
  ['sign_in', ['sign_in', 'sign_in_required', 'session_expired', 'no_session']],
  [
    'not_taken',
    [
      ...['hash_mismatch', 'too_large', 'try_later', 'frozen', 'phone_lost', 'damaged'],
      ...['receipt_signature', 'receipt_ledger_epoch', 'a_word_of_a_later_server', 'constructor'],
    ],
  ],
])('says %s for each of %j', (words, codes) => {
  expect(codes.map(lastAnswerOf)).toEqual(codes.map(() => words));
});

it('says nothing of an answer that came with a receipt: the server has lost the household since', () => {
  expect(['received', 'held', 'already_held'].map(lastAnswerOf)).toEqual([null, null, null]);
});
