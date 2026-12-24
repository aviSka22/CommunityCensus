import { useRef, useState } from 'react';

import { AppText } from '@/design-system/base/AppText';
import { MainButton } from '@/design-system/components/actions/buttons';
import { PinPad } from '@/design-system/components/entry/PinPad';
import { TopBar } from '@/design-system/components/structure/TopBar';
import { ScreenStates } from '@/design-system/states/ScreenStates';
import { SuccessState } from '@/design-system/states/SuccessState';
import type { TextKey } from '@/i18n';
import { appLock } from '@/services/app-lock';
import { useOffline } from '@/services/network-state';

export interface SetPinScreenProps {
  readonly title: TextKey;
  /** After the member has read that it is set. The three places are open then. */
  readonly onDone?: () => void;
  readonly onBack: () => void;
}

/** Chooses the PIN of the app, twice the same. It works with no network. */
export function SetPinScreen({ title, onDone, onBack }: SetPinScreenProps) {
  const offline = useOffline();
  const [length] = useState(appLock.pinLength);
  const [step, setStep] = useState<SetPinStep>('choose');
  const [typed, setTyped] = useState('');
  const [isDifferent, setIsDifferent] = useState(false);
  /** What was entered first. It is gone as soon as it was compared. */
  const first = useRef('');
  const goOn = useRef<() => void>(undefined);
  const isWriting = useRef(false);

  async function keep(pin: string) {
    isWriting.current = true;
    try {
      goOn.current = await appLock.setPin(pin);
      setStep('is_set');
    } catch {
      setStep('not_kept');
    }
    isWriting.current = false;
  }
  function type(next: string) {
    if (isWriting.current) return;
    setIsDifferent(false);
    setTyped(next);
    if (next.length < length) return;
    setTyped('');
    if (step === 'choose') {
      first.current = next;
      return setStep('once_more');
    }
    const isSame = first.current === next;
    first.current = '';
    if (isSame) return void keep(next);
    setIsDifferent(true);
    setStep('choose');
  }
  return (
    <SetPinView
      {...{ title, step, length, typed, isDifferent, offline, onBack }}
      onType={type}
      onAgain={() => setStep('choose')}
      onDone={() => {
        goOn.current?.();
        onDone?.();
      }}
    />
  );
}

/** `not_kept`: the phone could not write it down, and nothing has changed. */
export type SetPinStep = 'choose' | 'once_more' | 'is_set' | 'not_kept';

export interface SetPinViewProps {
  readonly title: TextKey;
  readonly step: SetPinStep;
  readonly length: number;
  readonly typed: string;
  /** The two were not the same, and it begins again. */
  readonly isDifferent: boolean;
  readonly offline: boolean;
  readonly onType: (typed: string) => void;
  readonly onAgain: () => void;
  readonly onDone: () => void;
  readonly onBack: () => void;
}

export function SetPinView(props: SetPinViewProps) {
  const { title, step, length, typed, isDifferent, offline } = props;
  const { onType, onAgain, onDone, onBack } = props;
  const isSet = step === 'is_set';
  return (
    <ScreenStates
      state={step === 'not_kept' ? 'error' : 'ready'}
      error={{
        what: 'gate.keyStore.what',
        keptSafe: 'gate.keyStore.what_to_do',
        onRetry: onAgain,
      }}
      offline={offline}
      top={<TopBar title={title} onBack={isSet ? undefined : onBack} />}
      action={
        isSet ? (
          <MainButton words="common.continue" onPress={onDone} testID="pin-continue" />
        ) : undefined
      }
      testID="set-pin"
    >
      {isSet ? (
        <SuccessState words="pin.is_set" />
      ) : (
        <>
          <AppText words="pin.why" align="center" />
          <PinPad
            label={
              step === 'choose'
                ? { key: 'pin.choose', values: { length: String(length) } }
                : 'pin.once_more'
            }
            length={length}
            value={typed}
            onChange={onType}
            error={isDifferent ? 'pin.different' : undefined}
          />
        </>
      )}
    </ScreenStates>
  );
}
