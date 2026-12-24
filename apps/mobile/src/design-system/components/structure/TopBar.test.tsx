import { screen } from '@testing-library/react-native';
import { StyleSheet, type TextStyle } from 'react-native';

import { renderIn } from '@/dev/render';

import { scale, type } from '../../tokens';
import { TextButton } from '../actions/buttons';
import { TopBar } from './TopBar';

it('caps every label in it, also that of a button at its right', async () => {
  await renderIn(
    { language: 'en', textSize: 'extraLarge', phoneScale: 2 },
    <TopBar
      title="app.name"
      onBack={jest.fn()}
      trailing={<TextButton words="entry.sign_in_again" onPress={jest.fn()} />}
    />,
  );
  const sizeOf = (text: string) =>
    StyleSheet.flatten<TextStyle>(screen.getByText(text).props['style'])?.fontSize;
  expect(sizeOf('Back')).toBe(type.labelStrong.size * scale.maxBars);
  expect(sizeOf('Community Census')).toBe(type.title.size * scale.maxBars);
  expect(sizeOf('Sign in again')).toBe(type.labelStrong.size * scale.maxBars);
});
