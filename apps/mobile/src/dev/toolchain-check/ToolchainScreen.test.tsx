import { screen, userEvent } from '@testing-library/react-native';

import { renderIn } from '@/dev/render';
import type { AppInfo } from '@/services/app-info';

import { ToolchainScreen } from './ToolchainScreen';

const mockPush = jest.fn();
const mockBuild = { buildNumber: '7', apiBaseUrl: 'https://api.test.example.org' };
let mockInfo: AppInfo = { variant: 'preview', version: '0.1.0', ...mockBuild };

jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('@/services/app-info', () => ({ readAppInfo: () => mockInfo }));
jest.mock('@/services/auth', () => ({
  auth: { holdings: () => Promise.resolve({ session: true, device: true, upload: false }) },
}));
jest.mock('@/services/collection', () => ({
  collection: { timing: { taken: () => ({ add_household: [310], step: [90, 70], save: [] }) } },
}));
jest.mock('@/services/local-store', () => ({
  localStore: {
    records: () => ({
      verifyAllHashes: () => Promise.resolve({ looked: 20, wrong: [] }),
      listRecords: () => Promise.resolve(Array.from({ length: 20 })),
      listDrafts: () => Promise.resolve([{ step: 'review' }]),
    }),
  },
}));
jest.mock('@/dev/toolchain-check/phone-parts', () => {
  const { PhoneFolder } =
    jest.requireActual<typeof import('@/storage/node/phone')>('@/storage/node/phone');
  const phone = new PhoneFolder();
  phone.hasCipher = false;
  return {
    phoneParts: {
      ...phone.parts(),
      isOutOfBackup: () => true,
      keyStore: { set: () => Promise.resolve(), get: () => Promise.resolve(null) },
      fonts: () => [],
    },
  };
});
jest.mock('expo-network', () => ({
  addNetworkStateListener: () => ({ remove: () => undefined }),
  getNetworkStateAsync: () => Promise.resolve({ isConnected: true }),
}));

describe('the toolchain screen', () => {
  const said = jest.fn();
  beforeEach(() => {
    said.mockClear();
    jest.spyOn(console, 'info').mockImplementation(said);
  });
  afterEach(() => jest.restoreAllMocks());

  it('shows the name, the build and the nine lines in a test build', async () => {
    mockInfo = { variant: 'preview', version: '0.1.0', ...mockBuild };
    await renderIn({ language: 'kn' }, <ToolchainScreen />);
    expect(screen.getByText('Community Census')).toBeOnTheScreen();
    expect(screen.getByText('preview: 0.1.0 (7)')).toBeOnTheScreen();
    expect(await screen.findByText('Network: on: ok')).toBeOnTheScreen();
    const lines = [
      'cipher',
      'writer',
      'backup',
      'hash',
      'record',
      'signature',
      'keystore',
      'font',
      'network',
    ];
    for (const id of lines) {
      expect(await screen.findByTestId(`check-${id}`)).toBeOnTheScreen();
    }
    expect(screen.getByText('Database cipher: no cipher: failed')).toBeOnTheScreen();
    expect(screen.getByText('Session: held')).toBeOnTheScreen();
    expect(screen.getByText('Device code: held')).toBeOnTheScreen();
    expect(screen.getByText('Upload credential: none')).toBeOnTheScreen();
  });

  it('says what the phone holds and how long three things took, also to the log', async () => {
    await renderIn({ language: 'kn' }, <ToolchainScreen />);
    expect(await screen.findByText('Records: 20 held, 20 verified')).toBeOnTheScreen();
    expect(screen.getByText('Drafts: review')).toBeOnTheScreen();
    expect(screen.getByText('step: 80 ms, median of 2')).toBeOnTheScreen();
    expect(said.mock.calls.flat()).toEqual([
      'timing add_household 1 310',
      'timing step 2 80',
      'timing save 0 -',
      'store 20 20 review',
    ]);
  });

  it('leads to the gallery in a test build', async () => {
    mockInfo = { variant: 'development', version: '0.1.0', ...mockBuild };
    await renderIn({ language: 'kn' }, <ToolchainScreen />);
    await userEvent.press(screen.getByRole('button', { name: 'ಗ್ಯಾಲರಿ ತೆರೆಯಿರಿ' }));
    expect(mockPush).toHaveBeenCalledWith('/gallery');
  });
});
