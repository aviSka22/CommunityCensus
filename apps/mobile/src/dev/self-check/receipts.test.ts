/** @jest-environment node */
import { receiptsOf } from './receipts';

import reference from '../../../../../data/reference/receipt/vectors.json';

jest.mock('@/services/collection', () =>
  jest.requireActual<object>('@/services/collection/timing'),
);

const always = () => true;
/** A clock on which each check takes as long as the next of these says, and then the first again. */
const clockOf = (...took: readonly number[]) => {
  let at = 0;
  let looks = 0;
  return () => {
    if (looks % 2 === 1) at += took[((looks - 1) / 2) % took.length] ?? 0;
    looks += 1;
    return at;
  };
};
const said = async (section: ReturnType<typeof receiptsOf>, isStillThere = always) =>
  (await section.lines(isStillThere)).map(({ id, value, ok }) => [id, value, ok]);
type Vectors = typeof reference.vectors;
const withVectors = (change: (vectors: Vectors) => Vectors) => ({
  ...reference,
  vectors: change(structuredClone(reference.vectors)),
});

describe('the receipts on the self-check screen', () => {
  it('are judged as the server’s own vectors say, and one signature is timed 100 times', async () => {
    expect(await said(receiptsOf(reference, clockOf(30, 31.26, 90)))).toEqual([
      ['passed', '18 of 18', true],
      ['verify', '31.3 ms (100)', null],
    ]);
  });

  it('fail where a true receipt is not believed, and where a wrong one is', async () => {
    const spoiled = withVectors((vectors) =>
      vectors.map((one) =>
        one.name === 'first-revision'
          ? { ...one, receipt: { ...one.receipt, ledger_no: one.receipt.ledger_no + 1 } }
          : one,
      ),
    );
    expect((await said(receiptsOf(spoiled, clockOf(1))))[0]).toEqual(['passed', '17 of 18', false]);
    const believed = withVectors((vectors) =>
      vectors.map((one) => (one.name === 'last-revision' ? { ...one, fails: 'signature' } : one)),
    );
    expect((await said(receiptsOf(believed, clockOf(1))))[0]).toEqual([
      'passed',
      '17 of 18',
      false,
    ]);
    const wrongReason = withVectors((vectors) =>
      vectors.map((one) => (one.fails === 'rev' ? { ...one, fails: 'signature' } : one)),
    );
    expect((await said(receiptsOf(wrongReason, clockOf(1))))[0]?.[1]).toBe('17 of 18');
  });

  it('stop when the screen is left, and are measured once while the app runs', async () => {
    let looks = 0;
    const now = jest.fn(clockOf(5));
    const section = receiptsOf(reference, now);
    expect(await said(section, () => (looks += 1) < 4)).toEqual([]);
    expect(now).toHaveBeenCalledTimes(3 * 2);
    const first = await said(section);
    expect(first[0]).toEqual(['passed', '18 of 18', true]);
    now.mockClear();
    expect(await said(section)).toEqual(first);
    expect(now).not.toHaveBeenCalled();
  });
});
