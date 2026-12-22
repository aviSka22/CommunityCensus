import { screen, userEvent } from '@testing-library/react-native';

import { renderIn } from '@/dev/render';
import type { AppInfo } from '@/services/app-info';

import { PlaceholderScreen } from './PlaceholderScreen';

const mockPush = jest.fn();
const mockBuild = { buildNumber: '7', apiBaseUrl: 'https://api.test.example.org' };
let mockInfo: AppInfo = { variant: 'preview', version: '0.1.0', ...mockBuild };

jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('@/services/app-info', () => ({ readAppInfo: () => mockInfo }));
jest.mock('@/dev/toolchain-check/phone-parts', () => ({
  phoneParts: {
    readCipherVersion: () => Promise.resolve(''),
    sha256: () => Promise.resolve(new Uint8Array(32)),
    keyStore: { set: () => Promise.resolve(), get: () => Promise.resolve(null) },
    fonts: () => [],
  },
}));
jest.mock('expo-network', () => ({
  addNetworkStateListener: () => ({ remove: () => undefined }),
  getNetworkStateAsync: () => Promise.resolve({ isConnected: true }),
}));

describe('placeholder screen', () => {
  it('shows the name, the build and the six lines in a test build', async () => {
    mockInfo = { variant: 'preview', version: '0.1.0', ...mockBuild };
    await renderIn({ language: 'kn' }, <PlaceholderScreen />);
    expect(screen.getByText('Community Census')).toBeOnTheScreen();
    expect(screen.getByText('preview: 0.1.0 (7)')).toBeOnTheScreen();
    expect(await screen.findByText('Network: on: ok')).toBeOnTheScreen();
    for (const id of ['cipher', 'hash', 'signature', 'keystore', 'font', 'network']) {
      expect(await screen.findByTestId(`check-${id}`)).toBeOnTheScreen();
    }
    expect(screen.getByText('Database cipher: no cipher: failed')).toBeOnTheScreen();
  });

  it('shows no test lines in a production build', async () => {
    mockInfo = { variant: 'production', version: '1.0.0', ...mockBuild };
    await renderIn({ language: 'kn' }, <PlaceholderScreen />);
    expect(screen.getByText('Community Census')).toBeOnTheScreen();
    expect(screen.queryByTestId('check-cipher')).toBeNull();
    expect(screen.queryByTestId('build-line')).toBeNull();
    expect(screen.queryByTestId('open-gallery')).toBeNull();
  });

  it('leads to the gallery in a test build', async () => {
    mockInfo = { variant: 'development', version: '0.1.0', ...mockBuild };
    await renderIn({ language: 'kn' }, <PlaceholderScreen />);
    await userEvent.press(screen.getByRole('button', { name: 'ಗ್ಯಾಲರಿ ತೆರೆಯಿರಿ' }));
    expect(mockPush).toHaveBeenCalledWith('/gallery');
  });
});
