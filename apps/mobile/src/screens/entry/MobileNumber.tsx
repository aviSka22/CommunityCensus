import { useRouter } from 'expo-router';
import { useState } from 'react';

import { MainButton } from '@/design-system/components/actions/buttons';
import { NumberField } from '@/design-system/components/entry/NumberField';
import { TopBar } from '@/design-system/components/structure/TopBar';
import { ScreenStates } from '@/design-system/states/ScreenStates';
import type { Words } from '@/i18n';
import { auth, tenDigits, useAuth } from '@/services/auth';

import { useAttempt } from './useAttempt';

/** Also opened from inside the app to sign in again, with the member's number in place. */
export function MobileNumberScreen() {
  const router = useRouter();
  const { mobile } = useAuth();
  const [typed, setTyped] = useState(mobile ?? '');
  const { attempt, doing, error, setError, offline } = useAttempt<'sending'>();

  async function sendCode() {
    const number = tenDigits(typed);
    if (number === null) return setError('entry.mobile.ten_digits');
    const problem = await attempt('sending', async () => {
      await auth.requestCode(number);
      router.push('/otp');
    });
    if (problem?.code === 'not_invited') {
      setError(undefined);
      router.push('/not-invited');
    }
  }
  return (
    <MobileNumberView
      typed={typed}
      onType={setTyped}
      error={error}
      busy={doing === 'sending'}
      offline={offline}
      onSend={() => void sendCode()}
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/welcome'))}
    />
  );
}

export interface MobileNumberViewProps {
  readonly typed: string;
  readonly onType: (typed: string) => void;
  readonly error?: Words;
  readonly busy: boolean;
  readonly offline: boolean;
  readonly onSend: () => void;
  readonly onBack: () => void;
}

export function MobileNumberView(props: MobileNumberViewProps) {
  const { typed, onType, error, busy, offline, onSend, onBack } = props;
  return (
    <ScreenStates
      state="ready"
      offline={offline}
      offlineWords="state.needs_network"
      top={<TopBar title="entry.mobile.title" onBack={onBack} />}
      action={
        <MainButton
          words={busy ? 'entry.mobile.sending' : 'entry.mobile.send'}
          busy={busy}
          onPress={onSend}
          testID="send-code"
        />
      }
      testID="mobile"
    >
      <NumberField
        label="entry.mobile.label"
        hint="entry.mobile.hint"
        value={typed}
        onChange={onType}
        error={error}
        testID="mobile-number"
      />
    </ScreenStates>
  );
}
