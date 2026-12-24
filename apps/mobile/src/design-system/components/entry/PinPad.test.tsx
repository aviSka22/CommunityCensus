import { screen } from '@testing-library/react-native';
import { StyleSheet, type ViewStyle } from 'react-native';

import { renderIn } from '@/dev/render';

import { PinPad } from './PinPad';

/** What decides how wide each place is in the row of this key. */
const sharesBeside = (testID: string) =>
  screen.getByTestId(testID).parent?.children.map((place) => {
    if (typeof place === 'string') return place;
    const { flex, minWidth } = StyleSheet.flatten<ViewStyle>(place.props['style']) ?? {};
    return { flex, minWidth };
  });

it('has the keys of its last row under those of the others, beside an empty place', async () => {
  await renderIn({}, <PinPad label="gallery.pin" length={6} value="" onChange={jest.fn()} />);
  const [first, ...others] = sharesBeside('pin-1') ?? [];
  expect(others).toEqual([first, first]);
  expect(sharesBeside('pin-0')).toEqual([first, first, first]);
});
