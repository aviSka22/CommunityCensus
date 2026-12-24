import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { Linking } from 'react-native';

import { SECOND_TAP_MS } from '@/design-system/base/second-tap';
import { chosen, draw, newPhone, openForm, press } from '@/dev/form-on-phone';
import { renderIn } from '@/dev/render';
import type { Page } from '@/services/collection';
import {
  appOn,
  familyOf,
  fillPage,
  fillUpTo,
  lastSaved,
  openNewest,
  quiet,
  type App,
} from '@/services/collection/testing';
import { fixOf } from '@/services/location/testing';
import type { LocationRule } from '@/services/record-store/types';

import { LocationSheet } from './LocationStatus';

jest.mock('expo-router', () => ({
  useRouter: () => ({ dismissTo: () => undefined }),
  usePreventRemove: () => undefined,
}));
jest.mock('expo-network', () => ({
  addNetworkStateListener: () => ({ remove: () => undefined }),
  getNetworkStateAsync: () => Promise.resolve({ isConnected: true }),
}));

const family = familyOf(1);

/** Time goes on between two taps, also from one test to the next. */
let now = 0;
beforeEach(() => {
  jest.useFakeTimers({
    doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask', 'performance'],
  });
  jest.spyOn(performance, 'now').mockImplementation(() => (now += SECOND_TAP_MS));
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

/** The clock of the phone and its timers go on together. */
const pass = ({ world }: App, seconds: number) =>
  act(async () => {
    world.now = new Date(world.now.getTime() + seconds * 1000);
    jest.advanceTimersByTime(seconds * 1000);
    await quiet();
  });
const give = ({ phoneLocation }: App, accuracy: number) =>
  act(async () => {
    phoneLocation.give(fixOf(accuracy, 12.345678, 76.543219));
    await quiet();
  });

/** The form at a page behind the Place page, on a phone that has not found itself yet. */
async function openAt(at: Page, rule: LocationRule = 'try', allows = true) {
  const app = await openForm({ at: 'place', family, rule });
  app.phoneLocation.allows = allows;
  await act(async () => {
    fillPage(app.flow, family);
    await fillUpTo(app, at, family);
    await quiet();
  });
  return app;
}
const line = () => screen.queryByTestId('location-line');
const sheet = () => screen.getByTestId('location-status');
/** All that stands in the sheet, each text on a line of its own. */
const said = () =>
  within(sheet())
    .getAllByText(/./)
    .map(({ children }) => String(children[0]));

describe('the location line', () => {
  it('says in one word how it stands, from the place on and on every page behind it', async () => {
    const app = await openForm({ at: 'consent', isFilled: true, family, rule: 'try' });
    expect(line()).toBeNull();
    await press('next');
    // There is no district yet that would say whether to look.
    expect(screen.getByTestId('step-place')).toBeOnTheScreen();
    expect(line()).toBeNull();
    await act(async () => {
      fillPage(app.flow, family);
      await quiet();
    });
    expect(line()).toHaveTextContent('Looking');
    expect(line()).toHaveAccessibleName('Location, Looking');
    await give(app, 12);
    const pages: Page[] = [];
    while (app.flow.state().page !== 'review') {
      await act(async () => {
        fillPage(app.flow, family);
        await app.flow.next();
      });
      pages.push(app.flow.state().page);
      expect(screen.getByTestId(`step-${app.flow.state().page}`)).toBeOnTheScreen();
      expect(line()).toHaveTextContent('Found');
    }
    expect(pages).toEqual(['household', 'members', 'respondent', 'review']);
  });

  it('stands on no page before the place, also after Back', async () => {
    const app = await openAt('place');
    expect(line()).toHaveTextContent('Looking');
    await act(async () => {
      app.flow.back();
      await quiet();
    });
    expect(screen.getByTestId('step-consent')).toBeOnTheScreen();
    expect(line()).toBeNull();
  });

  it.each([
    ['the minute is over', 'Not found', 'try', async (app: App) => pass(app, 60)],
    ['the member meets the family elsewhere', 'Off', 'try', meetElsewhere],
    ['the district wants none', 'Off', 'off', () => Promise.resolve()],
  ] as const)('says so when %s: %s', async (_when, word, rule, happens) => {
    const app = await openAt('household', rule);
    await happens(app);
    expect(line()).toHaveTextContent(word);
  });
  function meetElsewhere({ flow }: App) {
    return act(async () => {
      flow.meetAt('no');
      await quiet();
    });
  }

  it('says that the phone does not allow it', async () => {
    await openAt('household', 'try', false);
    expect(line()).toHaveTextContent('Not allowed');
  });
});

describe('Location status', () => {
  it('says of a family met elsewhere only that, also where the change of its household holds a reading', async () => {
    const at = '2027-03-08T05:46:03Z';
    const reading = { lat_ud: 12_345_678, lon_ud: 76_543_219, accuracy_m: 9, at };
    await renderIn(
      { language: 'en', theme: 'light', textSize: 'normal' },
      <LocationSheet
        form={{
          atHome: 'no',
          location: { rule: 'try', state: 'found', reading },
          isAskedWhy: false,
        }}
        flow={{
          ...{ lookAgain: () => undefined, secondsLeft: () => 0 },
          ...{ save: () => Promise.resolve(), back: () => undefined },
        }}
        open
        onClose={() => undefined}
      />,
    );
    const elsewhere = 'Location is not taken when you meet a family away from home.';
    expect(said()).toEqual(['Location', 'Close', elsewhere]);
  });

  it('counts the minute down while the phone looks, and says how near it is, never where', async () => {
    const app = await openAt('household');
    await press('location-line');
    const rule =
      'In this district the phone tries to find the location. The household is saved without it too.';
    const looking = 'Looking for your location';
    expect(said()).toEqual(['Location', 'Close', rule, looking, '60 seconds left']);
    await pass(app, 1);
    await pass(app, 1);
    expect(screen.getByTestId('seconds-left')).toHaveTextContent('58 seconds left');
    await give(app, 45);
    expect(said().slice(3)).toEqual([looking, '58 seconds left', 'Found, within 45 metres']);
    await give(app, 12);
    expect(said()).toEqual(['Location', 'Close', rule, 'Found, within 12 metres', 'Try again']);
    // The place itself stands nowhere, in no text and in no name that is read aloud.
    expect(JSON.stringify(screen.toJSON())).not.toMatch(/12345678|76543219|12\.345|76\.543/);

    await press('look-again');
    expect(screen.getByTestId('seconds-left')).toHaveTextContent('60 seconds left');
    await pass(app, 60);
    expect(said()).toContain('Found, within 12 metres');
    await press('close');
    expect(screen.queryByTestId('location-status')).toBeNull();
  });

  it('says that the answers are safe where nothing was found, and looks again', async () => {
    const app = await openAt('household');
    await pass(app, 60);
    await press('location-line');
    expect(screen.getByTestId('state-error')).toHaveTextContent(
      /^Could not read the location\.The family's answers are safe\./,
    );
    expect(app.phoneLocation.listeners).toBe(0);
    await press('retry');
    expect(app.phoneLocation.listeners).toBe(1);
    expect(screen.getByTestId('seconds-left')).toHaveTextContent('60 seconds left');
  });

  it('leads to the settings of the phone where it is not allowed, and looks when it is then', async () => {
    const opened = jest.spyOn(Linking, 'openSettings').mockRejectedValue(new Error('No settings.'));
    const app = await openAt('household', 'required', false);
    await press('location-line');
    expect(said()).toEqual([
      'Location',
      'Close',
      'In this district the location is needed. If it is not found, you say why, and the household is saved.',
      'The phone does not let this app read the location.',
      "The family's answers are safe.",
      'Open phone settings',
    ]);
    await press('open-settings');
    expect(opened).toHaveBeenCalledTimes(1);
    // The member comes back from there.
    app.phoneLocation.allows = true;
    await act(async () => {
      app.flow.inFront(false);
      app.flow.inFront(true);
      await quiet();
    });
    expect(screen.getByTestId('seconds-left')).toBeOnTheScreen();
  });

  it.each([
    ['its district wants none', 'off', 'yes', 'Location is not taken here.'],
    [
      ...(['the family is met somewhere else', 'try', 'no'] as const),
      'Location is not taken when you meet a family away from home.',
    ],
  ] as const)('says why the phone does not look where %s', async (_why, rule, atHome, words) => {
    const app = await openAt('household', rule);
    await act(async () => {
      app.flow.meetAt(atHome);
      await quiet();
    });
    await press('location-line');
    expect(said()).toEqual(['Location', 'Close', words]);
    expect(app.phoneLocation.listeners).toBe(0);
  });
});

describe('Save in a district that wants a location', () => {
  const ROWS = ['no_signal_indoors', 'permission_refused', 'entered_later'];
  const reasons = () =>
    screen
      .queryAllByRole('radio')
      .map(({ props }) => String(props['testID']).replace('choice-', ''))
      .filter((id) => ROWS.includes(id));

  it('asks why there is none, with nothing chosen before, and saves with whatever is said', async () => {
    const app = await openAt('review', 'required');
    await press('save');
    expect(within(sheet()).getByText('No location was found. Choose why.')).toBeOnTheScreen();
    expect(reasons()).toEqual(ROWS);
    expect(chosen()).toEqual([]);
    await press('choice-entered_later');
    expect(screen.getByTestId('saved')).toBeOnTheScreen();
    expect(await lastSaved(app.store)).toMatchObject({
      location: { reason: 'entered_later' },
      flags: ['location_missing'],
    });
  });

  it('does not take the second tap on Save for a reason', async () => {
    await openAt('review', 'required');
    // Both come within one moment, so the clock stands still.
    jest.spyOn(performance, 'now').mockReturnValue((now += SECOND_TAP_MS));
    await press('save');
    await press('choice-no_signal_indoors');
    expect(screen.getByTestId('step-review')).toBeOnTheScreen();
    expect(reasons()).toEqual(ROWS);
  });

  it('goes back to Review with everything, and asks again at the next Save', async () => {
    const { flow } = await openAt('review', 'required');
    const before = flow.state().answers;
    await press('save');
    await press('close');
    expect(screen.queryByTestId('location-status')).toBeNull();
    expect(flow.state()).toMatchObject({ stage: 'form', page: 'review', answers: before });
    await press('save');
    expect(sheet()).toBeOnTheScreen();
  });

  it('looks for another minute from there, and is no more asked why once there is a reading', async () => {
    const app = await openAt('review', 'required');
    await press('save');
    await press('look-again');
    expect(screen.getByTestId('seconds-left')).toHaveTextContent('60 seconds left');
    expect(reasons()).toEqual(ROWS);
    await give(app, 9);
    expect(screen.queryByTestId('location-status')).toBeNull();
    await press('save');
    expect(await lastSaved(app.store)).toMatchObject({ location: { accuracy_m: 9 }, flags: [] });
  });

  it('leads to the settings of the phone too where it is not allowed', async () => {
    await openAt('review', 'required', false);
    await press('save');
    expect(reasons()).toEqual(ROWS);
    expect(screen.getByTestId('open-settings')).toBeOnTheScreen();
    expect(screen.queryByTestId('look-again')).toBeNull();
  });
});

describe('why the app asks for the location', () => {
  it('is said before the first form, and Continue leads through the question of the system', async () => {
    const app = await appOn(newPhone());
    app.world.rules = new Map();
    app.phoneLocation.isAsked = false;
    await draw(app);
    await act(() => app.flow.start());
    expect(screen.getByTestId('why-location')).toHaveTextContent(
      [
        'Why we ask for location',
        'It helps us check that families are counted in the right village.',
        'The phone looks only while a form is open, never between households.',
        'You can always save a household without it.',
        'Continue',
      ].join(''),
      { exact: false },
    );
    // One button leads on, and through the question.
    expect(screen.getAllByRole('button')).toHaveLength(1);
    expect(app.phoneLocation.wanted).toEqual([]);
    await fireEvent.press(screen.getByTestId('why-location-continue'));
    await act(quiet);
    expect(app.phoneLocation.wanted).toEqual(['ask']);
    expect(screen.getByTestId('step-meeting')).toBeOnTheScreen();

    await act(async () => {
      await app.flow.close();
      await openNewest(app.flow);
    });
    expect(screen.queryByTestId('why-location')).toBeNull();
    expect(app.phoneLocation.wanted).toEqual(['ask']);
  });
});
