import { MobileNumberView } from '@/screens/entry/MobileNumber';
import { NotInvitedView } from '@/screens/entry/NotInvited';
import { OtpView } from '@/screens/entry/Otp';
import { StartFailedScreen } from '@/screens/entry/StartFailed';
import { WelcomeView } from '@/screens/entry/Welcome';
import { waitWords } from '@/services/problem';

import { nothing } from '../gallery/Example';

import type { CapturedScreenProps } from './screens';

/** Ten digits that begin with 0 are no one's number. */
const MOBILE = '0912345678';

export function WelcomePage({ fixture }: CapturedScreenProps) {
  return (
    <WelcomeView
      chosen={null}
      isAskedFirst={fixture === 'not-chosen'}
      onChoose={nothing}
      onContinue={nothing}
    />
  );
}

export function MobileNumberPage({ fixture }: CapturedScreenProps) {
  return (
    <MobileNumberView
      typed={MOBILE}
      onType={nothing}
      error={
        fixture === 'refused'
          ? { key: 'error.otp_address_limit', values: { wait: waitWords(3000) } }
          : undefined
      }
      busy={fixture === 'sending'}
      offline={false}
      onSend={nothing}
      onBack={nothing}
    />
  );
}

export function OtpPage({ fixture }: CapturedScreenProps) {
  const isRefused = fixture === 'refused';
  return (
    <OtpView
      mobile={MOBILE}
      code={isRefused ? '' : '123456'}
      onType={nothing}
      error={isRefused ? 'error.code_exhausted' : undefined}
      doing={fixture === 'checking' ? 'checking' : null}
      offline={false}
      secondsToNewCode={isRefused ? 0 : 27}
      onContinue={nothing}
      onNewCode={nothing}
      onBack={nothing}
    />
  );
}

export function NotInvitedPage() {
  return <NotInvitedView onAnother={nothing} />;
}

export function StartFailedPage() {
  return <StartFailedScreen onRetry={nothing} />;
}
