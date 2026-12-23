import * as Location from 'expo-location';
import { Platform } from 'react-native';

import { devicePreferences } from '@/storage/device-prefs';

import { phoneLocation } from './platform';

// Only what is named here may be called: nothing of the background, and no single position.
jest.mock('expo-location', () => ({
  Accuracy: { Highest: 5 },
  PermissionStatus: { GRANTED: 'granted', DENIED: 'denied', UNDETERMINED: 'undetermined' },
  getForegroundPermissionsAsync: jest.fn(),
  requestForegroundPermissionsAsync: jest.fn(),
  watchPositionAsync: jest.fn(),
}));

const has = jest.mocked(Location.getForegroundPermissionsAsync);
const question = jest.mocked(Location.requestForegroundPermissionsAsync);
const watch = jest.mocked(Location.watchPositionAsync);

const answered = (status: 'granted' | 'denied' | 'undetermined') =>
  ({ status, granted: status === 'granted' }) as Location.LocationPermissionResponse;

beforeEach(() => {
  jest.clearAllMocks();
  devicePreferences.set('locationAsked', 'no');
  has.mockResolvedValue(answered('undetermined'));
});
afterEach(() => {
  jest.restoreAllMocks();
});

describe('the question of the system', () => {
  it('is noted before it is put, so an app that ends meanwhile does not put it again', async () => {
    expect(phoneLocation.wasAsked()).toBe(false);
    question.mockImplementation(() => {
      expect(phoneLocation.wasAsked()).toBe(true);
      return Promise.reject(new Error('The app is closing.'));
    });
    await expect(phoneLocation.ask()).rejects.toThrow();
    expect(question).toHaveBeenCalledTimes(1);
    expect(phoneLocation.wasAsked()).toBe(true);
  });

  it('is not put where the system has an answer already', async () => {
    for (const status of ['granted', 'denied'] as const) {
      has.mockResolvedValue(answered(status));
      await phoneLocation.ask();
      expect(await phoneLocation.isAllowed()).toBe(status === 'granted');
    }
    expect(question).not.toHaveBeenCalled();
  });

  it('is never put by asking whether it is allowed', async () => {
    expect(await phoneLocation.isAllowed()).toBe(false);
    expect(question).not.toHaveBeenCalled();
    expect(phoneLocation.wasAsked()).toBe(false);
  });
});

describe('listening to where the phone is', () => {
  const NOW = 1_800_000_000_000;
  const remove = jest.fn();
  /** What the library was given, and what the app hears of fixes that are so many seconds old. */
  async function heardOf(...ages: number[]) {
    jest.spyOn(Date, 'now').mockReturnValue(NOW);
    watch.mockResolvedValue({ remove });
    const heard: (number | null)[] = [];
    const stop = await phoneLocation.watch(({ accuracy }) => void heard.push(accuracy));
    const [options, callback] = watch.mock.calls[0]!;
    for (const age of ages) {
      const coords = {
        latitude: 10,
        longitude: 70,
        accuracy: age,
      } as Location.LocationObjectCoords;
      callback({ coords, timestamp: NOW - age * 1000 });
    }
    return { heard, stop, options };
  }

  it('asks for the best that the phone has, also of one that lies still, and opens nothing', async () => {
    const { options, stop } = await heardOf();
    expect(options).toEqual({
      ...{ accuracy: Location.Accuracy.Highest, distanceInterval: 0, timeInterval: 1000 },
      mayShowUserSettingsDialog: false,
    });
    expect(remove).not.toHaveBeenCalled();
    stop();
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it('leaves out the place that an iPhone knew before', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    expect((await heardOf(600, 10.5, 10, 1, -2)).heard).toEqual([10, 1, -2]);
  });

  it('hears each one of an Android phone, whose own clock may be wrong', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    expect((await heardOf(86_400, 3)).heard).toEqual([86_400, 3]);
  });
});
