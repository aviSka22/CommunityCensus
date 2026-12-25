import { useNavigation, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';

import { AppText } from '@/design-system/base/AppText';
import { MainButton, SecondaryButton } from '@/design-system/components/actions/buttons';
import { OTP_LENGTH, OtpField } from '@/design-system/components/entry/OtpField';
import { TopBar } from '@/design-system/components/structure/TopBar';
import { ScreenStates } from '@/design-system/states/ScreenStates';
import type { Words } from '@/i18n';
import { auth, useAuth } from '@/services/auth';
import { waitWords } from '@/services/problem';

import { useAttempt } from './useAttempt';

const SECOND = 1000;
/** After one of these the typed code is of no more use. */
const DEAD = ['code_expired', 'code_exhausted', 'code_used'];

/** Whole seconds until then, counted down on the screen. */
function useSecondsUntil(at: number): number {
  const [left, setLeft] = useState(() => Math.ceil((at - Date.now()) / SECOND));
  useEffect(() => {
    const look = () => setLeft(Math.ceil((at - Date.now()) / SECOND));
    look();
    const timer = setInterval(look, SECOND);
    return () => clearInterval(timer);
  }, [at]);
  return Math.max(0, left);
}

export function OtpScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const { asked } = useAuth();
  const [code, setCode] = useState('');
  const { attempt, doing, error, setError, offline } = useAttempt<'checking' | 'sending'>();
  const secondsLeft = useSecondsUntil(asked?.nextCodeAt ?? 0);
  const mobile = asked?.mobile ?? '';

  async function run(act: 'checking' | 'sending', ask: () => Promise<void>) {
    const problem = await attempt(act, ask);
    if (problem === null) return;
    if (DEAD.includes(problem.code)) setCode('');
    if (problem.code === 'not_invited') {
      setError(undefined);
      router.push('/not-invited');
    }
  }
  return (
    <OtpView
      mobile={mobile}
      code={code}
      onType={setCode}
      error={error}
      doing={doing}
      offline={offline}
      secondsToNewCode={secondsLeft}
      onContinue={() => {
        if (code.length < OTP_LENGTH) return setError('entry.otp.six_digits');
        void run('checking', async () => {
          const { memberId: before } = auth.state();
          await auth.verifyCode(code);
          // Back to the page that led here, as a saved household whose PIN was forgotten (S19). Of
          // another member nothing may be left on it, and the first sign-in was led here by none.
          const around = navigation.getParent();
          const isSame = before !== null && auth.state().memberId === before;
          if (isSame && around?.canGoBack() === true) around.goBack();
          else router.dismissTo('/');
        });
      }}
      onNewCode={() => {
        setCode('');
        void run('sending', () => auth.requestCode(mobile));
      }}
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/mobile'))}
    />
  );
}

export interface OtpViewProps {
  readonly mobile: string;
  readonly code: string;
  readonly onType: (code: string) => void;
  readonly error?: Words;
  readonly doing: 'checking' | 'sending' | null;
  readonly offline: boolean;
  readonly secondsToNewCode: number;
  readonly onContinue: () => void;
  readonly onNewCode: () => void;
  readonly onBack: () => void;
}

export function OtpView(props: OtpViewProps) {
  const { mobile, code, doing, secondsToNewCode } = props;
  return (
    <ScreenStates
      state="ready"
      offline={props.offline}
      offlineWords="state.needs_network"
      top={<TopBar title="entry.otp.title" onBack={props.onBack} />}
      action={
        <MainButton
          words={doing === 'checking' ? 'entry.otp.checking' : 'common.continue'}
          busy={doing === 'checking'}
          disabled={doing === 'sending'}
          onPress={props.onContinue}
          testID="check-code"
        />
      }
      testID="otp"
    >
      <AppText words={{ key: 'entry.otp.sent_to', values: { mobile } }} />
      <OtpField
        label="entry.otp.label"
        value={code}
        onChange={props.onType}
        error={props.error}
        testID="otp-code"
      />
      {secondsToNewCode > 0 ? (
        <AppText
          words={{ key: 'entry.otp.new_code_later', values: { wait: waitWords(secondsToNewCode) } }}
          tone="textSecondary"
          testID="new-code-later"
        />
      ) : (
        <SecondaryButton
          words={doing === 'sending' ? 'entry.mobile.sending' : 'entry.otp.new_code'}
          busy={doing === 'sending'}
          disabled={doing === 'checking'}
          onPress={props.onNewCode}
          testID="new-code"
        />
      )}
    </ScreenStates>
  );
}
