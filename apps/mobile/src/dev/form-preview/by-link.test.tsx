import { act, screen } from '@testing-library/react-native';

import { Phone } from '@/dev/phone';
import { choose } from '@/dev/render';
import { loadPages, openApp, press, signInOn, type } from '@/dev/whole-app';

const mockWhole = () => jest.requireActual<typeof import('@/dev/whole-app')>('@/dev/whole-app');
jest.mock('@/services/auth', () => mockWhole().auth);
jest.mock('@/services/local-store', () => mockWhole().localStore);
jest.mock('@/services/collection/app-form', () => mockWhole().appForm);
jest.mock('@/services/places/app-places', () => mockWhole().appPlaces);
jest.mock('@/services/sending', () => mockWhole().sending);
jest.mock('expo-network', () => mockWhole().network);
jest.mock('@/dev/self-check/toolchain/phone-parts', () => ({ phoneParts: {} }));
jest.mock('@/dev/form-preview/form-files');
loadPages('(dev)/_layout.tsx', '(dev)/form-preview.tsx', '(dev)/gallery/index.tsx');

const ANNA_ID = '5f0c9b52-8a6b-4f3e-9d0f-2f6f3f0a1b01';
const openAt = async (address: string) => {
  await act(() => choose({ language: 'en', languageChosen: 'yes' }));
  await openApp(await signInOn(new Phone(), ANNA_ID, undefined, { device_id: ANNA_ID }), address);
};

/** The flows of `e2e/keyboard` do the same on an emulator, where the keyboard is a real one. */
it('opens a step by its link, and Next says what is missing', async () => {
  await openAt('/form-preview?form=form-all-types&step=household');
  expect(screen.getByTestId('step-household')).toBeOnTheScreen();
  await type('field-head_name', 'Sample');
  expect(screen.queryAllByTestId('question-error')).toHaveLength(0);
  await press('next');
  expect(screen.getAllByTestId('question-error').length).toBeGreaterThan(0);
});

it('is reached from the gallery, and leads back to it', async () => {
  await openAt('/gallery');
  await press('open-form-preview');
  await press('choice-twelve');
  await press('open-form-v0001');
  expect(screen.getByTestId('step-consent')).toBeOnTheScreen();
  await press('open-panel');
  expect(screen.getAllByText(/^person \d+: /)).toHaveLength(12);
  await press('close');
  await press('back');
  expect(screen.getByTestId('form-list')).toBeOnTheScreen();
  await press('back');
  expect(screen.getByTestId('gallery')).toBeOnTheScreen();
});
