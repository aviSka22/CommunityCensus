/** @jest-environment node */
import { begin, walksOf } from './trim-walk-testing';

walksOf(1);

it('names what is lost behind a copy that an earlier restore had passed over', async () => {
  const world = await begin();
  const { take } = world;
  const hears = () => take({ kind: 'checkIn', spoilt: 'nothing' });
  const sendsOne = async () => {
    await take({ kind: 'save' });
    await take({ kind: 'send', reply: 'comes' });
  };
  await take({ kind: 'copy' });
  await take({ kind: 'others', count: 3 });
  await take({ kind: 'copy' });

  // The first copy comes back. The next two entries of the ledger are of this phone now, under
  // numbers that the second copy has for others.
  await take({ kind: 'restore', of: 0 });
  await hears();
  await sendsOne();
  await take({ kind: 'copy' });
  await hears();
  await take({ kind: 'passes', hours: 7 * 24 });
  await hears();
  await hears();
  await sendsOne();
  expect(world.households()).toMatchObject([{ state: 'trimmed' }, { state: 'received' }]);

  // Then somebody finds the second one good after all.
  await take({ kind: 'restore', of: 1 / 3 });
  await hears();
  expect(world.households()).toMatchObject([{ state: 'trimmed' }, { state: 'saved' }]);
  expect(await world.lost()).toEqual([world.households()[0]?.id]);
  await world.quietly();
  await world.end();
});
