import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';

import { AppText } from '@/design-system/base/AppText';
import { MainButton } from '@/design-system/components/actions/buttons';
import { TopBar } from '@/design-system/components/structure/TopBar';
import { ScreenStates } from '@/design-system/states/ScreenStates';
import { CodeNeeded } from '@/screens/entry/PinEntry';
import { SetPinScreen } from '@/screens/entry/SetPin';
import { UnlockView, useCodeInstead } from '@/screens/entry/Unlock';
import { useStanding, useUnlock, type Looked } from '@/screens/entry/useUnlock';
import { useOffline } from '@/services/network-state';

/** Says which unlock this phone uses. Where that is the PIN of the app, it is set and changed here. */
export function AppLockScreen() {
  const router = useRouter();
  const { looked, look } = useStanding();
  return (
    <AppLockView
      {...looked}
      offline={useOffline()}
      onPin={() => router.navigate('/settings/pin')}
      onCode={useCodeInstead().onCode}
      onLookAgain={() => void look()}
      onBack={() => router.back()}
    />
  );
}

export interface AppLockViewProps extends Looked {
  readonly offline: boolean;
  readonly onPin: () => void;
  readonly onCode: () => void;
  readonly onLookAgain: () => void;
  readonly onBack: () => void;
}

const WHICH = { phone: 'lock.by_phone', pin: 'lock.by_pin', new_pin: 'lock.no_pin' } as const;

export function AppLockView(props: AppLockViewProps) {
  const { standing, isSilent, offline, onPin, onCode, onLookAgain, onBack } = props;
  const by = standing?.by ?? 'phone';

  function action() {
    if (standing === null || by === 'phone') return undefined;
    if (by === 'code') {
      return <MainButton words="pin.with_code" onPress={onCode} testID="sign-in-with-code" />;
    }
    const words = by === 'pin' ? 'pin.change' : 'pin.set';
    return <MainButton words={words} onPress={onPin} testID="set-pin-here" />;
  }
  return (
    <ScreenStates
      state={isSilent ? 'error' : standing === null ? 'loading' : 'ready'}
      error={{
        what: 'gate.keyStore.what',
        keptSafe: 'gate.keyStore.what_to_do',
        onRetry: onLookAgain,
      }}
      offline={offline}
      top={<TopBar title="lock.settings" onBack={onBack} />}
      action={action()}
      testID="settings-app-lock-page"
    >
      {by === 'code' ? <CodeNeeded /> : <AppText words={WHICH[by]} testID={`lock-by-${by}`} />}
      <AppText words="lock.when" />
    </ScreenStates>
  );
}

/**
 * Set PIN and Change PIN. Who has one enters it first, however lately they have done so: whoever
 * holds the phone for a moment could otherwise put one of their own in its place.
 */
export function PinScreen() {
  const router = useRouter();
  const onBack = () => router.back();
  /** Set once a new one may be chosen. It stays while the page goes away. */
  const [chooses, setChooses] = useState<'pin.set' | 'pin.change' | null>(null);
  const unlocking = useUnlock({
    prompt: 'lock.prompt',
    onRight: () => setChooses('pin.change'),
  });
  const ways = useCodeInstead();
  const offline = useOffline();
  const by = unlocking.standing?.by;
  if (by === 'phone') return <Redirect href="/settings/app-lock" />;
  const title = chooses ?? (by === 'new_pin' ? 'pin.set' : null);
  if (title !== null) {
    const onDone = () => {
      setChooses(title);
      onBack();
    };
    return <SetPinScreen {...{ title, onDone, onBack }} />;
  }
  return (
    <UnlockView
      {...unlocking}
      {...ways}
      title="pin.change"
      label="pin.enter_old"
      offline={offline}
      onBack={onBack}
    />
  );
}
