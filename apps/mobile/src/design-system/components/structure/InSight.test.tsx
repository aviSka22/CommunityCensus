import { renderIn } from '@/dev/render';

import { AppText } from '../../base/AppText';
import { InSight, SightContext } from './InSight';

it('moves the page once for each time it is told to look, and not before', async () => {
  const bring = jest.fn();
  // The page's own, the same each time it is drawn.
  const sight = { bring };
  const page = (look: object | null) => (
    <SightContext value={sight}>
      <InSight look={look}>
        <AppText words="gallery.short" />
      </InSight>
    </SightContext>
  );
  const { rerender } = await renderIn({}, page(null));
  expect(bring).not.toHaveBeenCalled();
  const look = { at: 'mobile' };
  await rerender(page(look));
  await rerender(page(look));
  expect(bring).toHaveBeenCalledTimes(1);
  // The same question again: the member pressed Next again, and has scrolled away since.
  await rerender(page({ ...look }));
  expect(bring).toHaveBeenCalledTimes(2);
  await rerender(page(null));
  expect(bring).toHaveBeenCalledTimes(2);
});
