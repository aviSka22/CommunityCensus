import { screen } from '@testing-library/react-native';
import { StyleSheet, type ViewStyle } from 'react-native';

import { renderIn } from '@/dev/render';

import { layout } from '../../tokens';
import { DateField, NO_DATE } from './DateField';

it('sets the year as far below the day and the month as one question below another', async () => {
  // At this size two boxes fill a row, and the third begins the next.
  await renderIn(
    { textSize: 'extraLarge', phoneScale: 2 },
    <DateField label="gallery.moved_in" value={NO_DATE} onChange={jest.fn()} testID="date" />,
  );
  const style = StyleSheet.flatten<ViewStyle>(screen.getByTestId('date').props['style']);
  expect(style).toMatchObject({ flexWrap: 'wrap', rowGap: layout.questionGap });
});
