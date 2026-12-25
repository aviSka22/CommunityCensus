import { screen, userEvent } from '@testing-library/react-native';

import { SECOND_TAP_MS } from '@/design-system/base/second-tap';
import { renderIn, type Cell } from '@/dev/render';

import { UpdateView, type UpdateMode, type UpdateViewProps } from './Update';

jest.mock('expo-router', () => ({ useRouter: () => ({}), Redirect: () => null }));
jest.mock('@/services/local-store', () => ({ localStore: { subscribe: jest.fn() } }));

/** Time goes on between two taps, also from one test to the next. */
let now = 0;
beforeEach(() => {
  jest.spyOn(performance, 'now').mockImplementation(() => (now += SECOND_TAP_MS));
});
afterEach(() => jest.restoreAllMocks());

const none = () => undefined;
const required = (isStopped: boolean): UpdateMode => ({
  ...{ kind: 'required', stopsOn: '2027-03-22', isStopped },
  ...{ told: 'required:9', isNew: true },
});
const available: UpdateMode = { kind: 'available', build: 9, version: '1.2.0', isNew: true };

const draw = (mode: UpdateMode, change: Partial<UpdateViewProps> = {}, cell: Partial<Cell> = {}) =>
  renderIn(
    { language: 'en', textSize: 'normal', ...cell },
    <UpdateView
      mode={mode}
      offline={false}
      link={null}
      onUpdate={none}
      onContinue={none}
      {...change}
    />,
  );
const press = (testID: string) => userEvent.setup().press(screen.getByTestId(testID));

describe('the page says', () => {
  it.each<[string, UpdateMode, string, string]>([
    [
      'that a newer app is there',
      available,
      'A new version of the app is ready',
      'Your saved entries are safe on this phone.',
    ],
    [
      'until when new families can be added',
      required(false),
      'Please update the app by 22 Mar 2027',
      'From that day you can add a new family only after updating.',
    ],
    [
      'that this app is too old for them',
      required(true),
      'This app is too old for new entries.',
      'Entries on this phone are safe and are still sent.',
    ],
  ])('%s', async (_what, mode, words, detail) => {
    await draw(mode);
    expect(screen.getByTestId(`update-${mode.kind}`)).toHaveTextContent(words);
    expect(screen.getByText(detail)).toBeOnTheScreen();
    expect(screen.queryByText('Version 1.2.0') !== null).toBe(mode.kind === 'available');
  });

  it('nothing of a version that the server did not name', async () => {
    await draw({ ...available, version: null });
    expect(screen.queryByText(/^Version/)).toBeNull();
  });
});

describe('the member', () => {
  it('can update or go on', async () => {
    const [onUpdate, onContinue] = [jest.fn(), jest.fn()];
    for (const mode of [available, required(false), required(true)]) {
      await draw(mode, { onUpdate, onContinue });
      await press('update-now');
      await press('go-on-without');
      await screen.unmount();
    }
    expect([onUpdate.mock.calls.length, onContinue.mock.calls.length]).toEqual([3, 3]);
  });

  it('has no way on where the records here are of a newer app', async () => {
    await draw({ kind: 'newer' }, { onContinue: undefined });
    expect(screen.getByTestId('update-newer')).toBeOnTheScreen();
    expect(screen.getAllByRole('button')).toHaveLength(1);
    expect(screen.getByTestId('update-now')).toBeEnabled();
  });

  it('is told without a network that the store needs one, and can still go on', async () => {
    const [onUpdate, onContinue] = [jest.fn(), jest.fn()];
    await draw(available, { offline: true, onUpdate, onContinue });
    expect(screen.getByTestId('state-offline')).toBeOnTheScreen();
    expect(screen.getByTestId('update-now')).toBeDisabled();
    expect(screen.getByTestId('update-now')).toHaveAccessibleName('Update now needs network');
    await press('update-now');
    await press('go-on-without');
    expect(onUpdate).not.toHaveBeenCalled();
    expect(onContinue).toHaveBeenCalledTimes(1);
  });

  it('is given the link to open by hand where the store did not open', async () => {
    const link = 'https://play.example.org/store/apps/details?id=org.example.communitycensus&hl=kn';
    await draw(available, { link });
    expect(screen.getByTestId('no-store')).toHaveTextContent(/^Could not open the store\./);
    const text = String(screen.getByTestId('store-link').children.join(''));
    // The places where a line may end are none of its letters.
    expect(text.replaceAll('\u200B', '')).toBe(link);
    expect(Math.max(...text.split('\u200B').map(({ length }) => length))).toBeLessThan(20);
  });
});
