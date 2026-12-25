import { act, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';

import { ANNA, BELA, Phone, refusal, sentCode, signedIn } from '@/dev/phone';
import { choose } from '@/dev/render';
import {
  assemble,
  connect,
  loadPages,
  openApp as open,
  press,
  running,
  signInOn,
  tap,
  type,
  user,
} from '@/dev/whole-app';

const mockWhole = () => jest.requireActual<typeof import('@/dev/whole-app')>('@/dev/whole-app');
jest.mock('@/services/auth', () => mockWhole().auth);
jest.mock('@/services/local-store', () => mockWhole().localStore);
jest.mock('@/services/collection/app-form', () => mockWhole().appForm);
jest.mock('@/services/places/app-places', () => mockWhole().appPlaces);
jest.mock('@/services/sending', () => mockWhole().sending);
jest.mock('expo-network', () => mockWhole().network);
loadPages();

const go = (address: '/' | '/mobile' | '/otp' | '/not-invited') =>
  act(() => router.navigate(address));
const signedInPhone = () => signInOn(new Phone(), 'anna');

beforeEach(() => act(() => choose({ language: 'kn', languageChosen: 'no' })));

describe('a first run', () => {
  it('opens at Welcome, with the mark, the name and the two languages', async () => {
    const app = await open(new Phone());
    expect(app.getPathname()).toBe('/welcome');
    expect(screen.getByTestId('welcome')).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Community Census' })).toBeOnTheScreen();
    const rows = screen.getAllByRole('radio');
    expect(rows.map((row) => row.props['accessibilityLabel'] as string)).toEqual([
      'ಕನ್ನಡ',
      'English',
    ]);
    for (const row of rows) expect(row).not.toBeChecked();
  });

  it.each(['/', '/mobile', '/otp', '/not-invited', '/no-such-page'])(
    'a link to %s leads to Welcome until a language is chosen',
    async (address) => {
      const app = await open(new Phone(), address);
      expect(app.getPathname()).toBe('/welcome');
    },
  );

  it('goes nowhere else before the choice, and on after it', async () => {
    const app = await open(new Phone());
    await press('continue');
    expect(screen.getByText('ಮೊದಲು ಭಾಷೆಯನ್ನು ಆಯ್ಕೆ ಮಾಡಿ.')).toBeOnTheScreen();
    for (const address of ['/', '/mobile', '/otp', '/not-invited'] as const) {
      await go(address);
      expect(app.getPathname()).toBe('/welcome');
    }
    await tap(screen.getByRole('radio', { name: 'English' }));
    expect(screen.getByText('Choose your language')).toBeOnTheScreen();
    expect(screen.queryByText('Choose a language first.')).toBeNull();
    await press('continue');
    expect(app.getPathname()).toBe('/mobile');
    // The code is asked for on the screen before it, and the app needs a member: no step is lost.
    for (const address of ['/otp', '/'] as const) {
      await go(address);
      expect(app.getPathname()).toBe('/mobile');
    }
  });
});

describe('signing in', () => {
  beforeEach(() => act(() => choose({ language: 'en', languageChosen: 'yes' })));

  it('leads from the number over the code into the app, and Back does not return', async () => {
    const phone = new Phone();
    const app = await open(phone);
    phone.replies = [sentCode, signedIn('anna')];
    await press('continue');
    await type('mobile-number', ANNA);
    await press('send-code');
    expect(app.getPathname()).toBe('/otp');
    expect(screen.getByText(`A code was sent to ${ANNA}.`)).toBeOnTheScreen();
    await type('otp-code', '123456');
    // Nothing is sent by itself.
    expect(phone.sent).toHaveLength(1);
    await press('check-code');
    expect(app.getPathname()).toBe('/');
    expect(screen.getByTestId('home')).toBeOnTheScreen();
    expect(router.canGoBack()).toBe(false);
  });

  it('keeps the number and the code from the address', async () => {
    const phone = new Phone();
    const app = await open(phone, '/mobile');
    phone.replies = [sentCode];
    await type('mobile-number', ANNA);
    await press('send-code');
    expect(JSON.stringify(app.getRouterState())).not.toContain(ANNA);
    expect(app.getPathnameWithParams()).toBe('/otp');
  });

  it('asks for ten digits and for six before it asks the server', async () => {
    const phone = new Phone();
    await open(phone, '/mobile');
    await type('mobile-number', '09123');
    await press('send-code');
    expect(screen.getByText('Write all ten digits of the number.')).toBeOnTheScreen();
    expect(phone.sent).toHaveLength(0);
    // Kannada digits are digits.
    await type('mobile-number', '೪೫೬೭೮');
    phone.replies = [sentCode];
    await press('send-code');
    expect(phone.sent[0]?.body).toEqual({ mobile: ANNA });
    await type('otp-code', '123');
    await press('check-code');
    expect(screen.getByText('Write all six digits of the code.')).toBeOnTheScreen();
    expect(phone.sent).toHaveLength(1);
  });

  it('says that a number is not invited, and lets the member try another', async () => {
    const phone = new Phone();
    const app = await open(phone, '/mobile');
    phone.replies = [refusal(403, 'not_invited')];
    await type('mobile-number', BELA);
    await press('send-code');
    expect(app.getPathname()).toBe('/not-invited');
    expect(screen.getByText(/^Ask your leader for an invitation, or wait/)).toBeOnTheScreen();
    await press('another-number');
    expect(app.getPathname()).toBe('/mobile');
    expect(screen.getByTestId('mobile-number')).toHaveDisplayValue(BELA);
    expect(screen.queryByTestId('question-error')).toBeNull();
  });

  it('counts down to a new code, and clears a code that is of no more use', async () => {
    const phone = new Phone();
    await open(phone, '/mobile');
    phone.replies = [
      sentCode,
      refusal(422, 'code_exhausted'),
      { ...sentCode, resend_after_seconds: 60 },
    ];
    await type('mobile-number', ANNA);
    await press('send-code');
    expect(screen.getByText('You can ask for a new code in 30 seconds.')).toBeOnTheScreen();
    expect(screen.queryByTestId('new-code')).toBeNull();
    await type('otp-code', '111111');
    await press('check-code');
    expect(
      screen.getByText('A wrong code was typed five times. Ask for a new one.'),
    ).toBeOnTheScreen();
    expect(screen.getByTestId('otp-code')).toHaveDisplayValue('');
    await act(() => jest.advanceTimersByTime(31_000));
    await press('new-code');
    expect(phone.sent.at(-1)?.body).toEqual({ mobile: ANNA });
    expect(screen.getByText('You can ask for a new code in 60 seconds.')).toBeOnTheScreen();
    expect(screen.queryByTestId('question-error')).toBeNull();
  });

  it('says that there is no network, asks nothing and keeps what was typed', async () => {
    const phone = new Phone();
    await open(phone, '/mobile');
    await connect(false);
    expect(screen.getByText('No network. This step needs it.')).toBeOnTheScreen();
    await type('mobile-number', ANNA);
    await press('send-code');
    expect(screen.getByTestId('question-error')).toHaveTextContent(/^There is no network/);
    expect(screen.getByTestId('mobile-number')).toHaveDisplayValue(ANNA);
    expect(phone.sent).toHaveLength(0);
  });
});

describe('a member who is signed in', () => {
  beforeEach(() => act(() => choose({ language: 'en', languageChosen: 'yes' })));

  it('comes straight in, also when the session is over', async () => {
    const phone = await signedInPhone();
    phone.keys.delete('session.anna');
    const app = await open(phone);
    expect(app.getPathname()).toBe('/');
    expect(screen.getByTestId('home')).toBeOnTheScreen();
    expect(phone.sent).toHaveLength(0);
  });

  it('signs in again from inside, with the number in place, and comes back', async () => {
    const phone = await signedInPhone();
    const app = await open(phone);
    phone.replies = [sentCode, signedIn('anna', { upload_credential: null })];
    await act(() => router.navigate('/mobile'));
    expect(screen.getByTestId('mobile-number')).toHaveDisplayValue(ANNA);
    await press('send-code');
    await type('otp-code', '123456');
    await press('check-code');
    expect(app.getPathname()).toBe('/');
    expect(router.canGoBack()).toBe(false);
  });

  it('goes back to the app from the number', async () => {
    const app = await open(await signedInPhone());
    await act(() => router.navigate('/mobile'));
    await user.press(screen.getByRole('button', { name: 'Back' }));
    expect(app.getPathname()).toBe('/');
  });
});

describe('the first gate', () => {
  beforeEach(() => act(() => choose({ language: 'en', languageChosen: 'yes' })));
  const pressAgain = async (testID: 'retry' | 'carry-on') => {
    await press(testID);
    await act(() => running.store.check());
  };

  it.each(['/', '/mobile', '/otp', '/welcome', '/no-such-page'])(
    'lets nobody past it to %s when the build has no cipher',
    async (address) => {
      const phone = await signedInPhone();
      phone.disk.hasCipher = false;
      await open(phone, address);
      expect(screen.getByTestId('encryption-gate')).toBeOnTheScreen();
      expect(screen.getByTestId('state-error')).toHaveTextContent(
        /^This app cannot protect records on this phone, so it will not collect\.Nothing on this/,
      );
      expect(screen.queryByTestId('home')).toBeNull();
      expect(screen.queryByTestId('welcome')).toBeNull();
      await pressAgain('retry');
      expect(screen.getByTestId('encryption-gate')).toBeOnTheScreen();
      expect(running.store.records()).toBeNull();
    },
  );

  it.each([
    ['of who is signed in', /member\.current/],
    ["of the member's key", /^dbkey/],
  ])(
    'asks for a restart when the key store is silent %s, and opens when it answers',
    async (_what, silent) => {
      const phone = await signedInPhone();
      phone.silent = silent;
      const app = await open(phone);
      expect(screen.getByText('The storage of this phone did not answer.')).toBeOnTheScreen();
      expect(
        screen.getByText(/^If the phone is full, free some space\. Then restart/),
      ).toBeOnTheScreen();
      phone.silent = null;
      await pressAgain('retry');
      expect(app.getPathname()).toBe('/');
      expect(screen.getByTestId('home')).toBeOnTheScreen();
    },
  );

  it('says once that earlier work was kept, and lets the member carry on', async () => {
    const phone = await signedInPhone();
    phone.keys.delete('dbkey.anna');
    const app = await open(phone);
    expect(screen.getByTestId('gate-set-aside')).toHaveTextContent(
      /could not be opened\.It has been kept\. You can carry on\. Your leader will be told\.$/,
    );
    await press('carry-on');
    expect(screen.getByTestId('home')).toBeOnTheScreen();
    await app.unmount();
    await open(phone);
    expect(screen.getByTestId('home')).toBeOnTheScreen();
  });

  it('looks before it shows anything else', async () => {
    const phone = await signedInPhone();
    const { store } = assemble(phone);
    running.store = { ...store, check: () => Promise.resolve() };
    await renderRouter('./app', { initialUrl: '/' });
    expect(screen.getByRole('header', { name: 'Community Census' })).toBeOnTheScreen();
    expect(screen.getByRole('progressbar', { name: 'Loading' })).toBeOnTheScreen();
    expect(screen.queryByTestId('home')).toBeNull();
    await act(() => store.check());
    expect(screen.getByTestId('home')).toBeOnTheScreen();
  });
});
