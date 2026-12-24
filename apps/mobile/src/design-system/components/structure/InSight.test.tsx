import { fireEvent, screen } from '@testing-library/react-native';

import { renderIn } from '@/dev/render';

import { AppText } from '../../base/AppText';
import { TextField } from '../entry/TextField';
import { InSight, SightContext, type Piece } from './InSight';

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

it('tells the page where what is wrong stands, and whether the keyboard writes into it', async () => {
  const told: Piece[] = [];
  const sight = { bring: (piece: Piece) => told.push(piece) };
  const page = (error?: 'check.hard.mandatory_missing', hasField = true) => (
    <SightContext value={sight}>
      <InSight look={{}}>
        {hasField ? (
          <TextField
            label="gallery.short"
            value=""
            onChange={jest.fn()}
            error={error}
            testID="field"
          />
        ) : null}
      </InSight>
    </SightContext>
  );
  const { rerender } = await renderIn({}, page());
  expect(told.at(-1)).toMatchObject({ wrong: null, isTypedInto: false });
  await fireEvent(screen.getByTestId('field'), 'focus');
  await rerender(page('check.hard.mandatory_missing'));
  expect(told.at(-1)?.isTypedInto).toBe(true);
  expect(told.at(-1)?.wrong).not.toBeNull();
  await fireEvent(screen.getByTestId('field'), 'blur');
  await rerender(page());
  expect(told.at(-1)).toMatchObject({ wrong: null, isTypedInto: false });
  // The field of a list that closes goes without saying that it was left.
  await fireEvent(screen.getByTestId('field'), 'focus');
  await rerender(page(undefined, false));
  await rerender(page());
  expect(told.at(-1)?.isTypedInto).toBe(false);
});
