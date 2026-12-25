import { RiskyActionSheet } from '@/design-system/components/actions/RiskyActionSheet';
import { SetPinView, type SetPinStep } from '@/screens/entry/SetPin';
import { UnlockView } from '@/screens/entry/Unlock';
import type { Unlocking } from '@/screens/entry/useUnlock';
import { AppLockView } from '@/screens/settings/AppLock';
import { ConfirmByPinView, proofPart } from '@/screens/step-up/ConfirmStep';
import type { Confirming, ConfirmStep } from '@/screens/step-up/useConfirmation';

import { nothing } from '../gallery/Example';

import type { CapturedScreenProps } from './screens';

const BY_PHONE: Unlocking = {
  ...{ standing: { by: 'phone' }, isSilent: false, typed: '', problem: undefined },
  ...{ secondsLeft: 0, onType: nothing, onAsk: nothing, onLookAgain: nothing },
};
const BY_PIN: Unlocking = { ...BY_PHONE, standing: { by: 'pin', length: 4, waitSeconds: 0 } };

/** By what this phone opens, and how the unlock goes. */
const UNLOCK: Readonly<Record<string, Unlocking>> = {
  phone: BY_PHONE,
  'not-unlocked': { ...BY_PHONE, problem: 'lock.not_unlocked' },
  pin: { ...BY_PIN, typed: '12' },
  'pin-wrong': { ...BY_PIN, problem: 'pin.wrong' },
  'pin-wait': { ...BY_PIN, secondsLeft: 1800 },
  code: { ...BY_PHONE, standing: { by: 'code' } },
  silent: { ...BY_PHONE, standing: null, isSilent: true },
};
const NO_PIN: Unlocking = { ...BY_PHONE, standing: { by: 'new_pin' } };

const ways = { onCode: nothing, onForgot: nothing, onBack: nothing };

export function UnlockPage({ fixture }: CapturedScreenProps) {
  return <UnlockView {...(UNLOCK[fixture] ?? BY_PHONE)} {...ways} offline={false} />;
}

const STEPS: Readonly<Record<string, SetPinStep>> = {
  'once-more': 'once_more',
  'is-set': 'is_set',
  'not-kept': 'not_kept',
};

export function SetPinPage({ fixture }: CapturedScreenProps) {
  return (
    <SetPinView
      title={fixture === 'different' ? 'pin.change' : 'pin.set'}
      step={STEPS[fixture] ?? 'choose'}
      length={fixture === 'six' ? 6 : 4}
      typed={fixture === 'different' ? '' : '123'}
      isDifferent={fixture === 'different'}
      offline={false}
      onType={nothing}
      onAgain={nothing}
      onDone={nothing}
      onBack={nothing}
    />
  );
}

export function AppLockPage({ fixture }: CapturedScreenProps) {
  const { standing, isSilent } = fixture === 'no-pin' ? NO_PIN : (UNLOCK[fixture] ?? BY_PHONE);
  return (
    <AppLockView
      {...{ standing, isSilent }}
      offline={false}
      onPin={nothing}
      onCode={nothing}
      onLookAgain={nothing}
      onBack={nothing}
    />
  );
}

/** What is said in the sheet when an action was not confirmed. Every other fixture asks for the PIN. */
const SAID: Readonly<Record<string, ConfirmStep>> = {
  'no-answer': { kind: 'said', words: 'step_up.no_answer' },
  'sign-in-first': { kind: 'said', words: 'step_up.sign_in_first', leadsTo: 'sign_in' },
  'set-pin-first': { kind: 'said', words: 'step_up.set_pin_first', leadsTo: 'set_pin' },
};

/** The last step of a risky action, in its sheet. */
export function ConfirmPage({ fixture }: CapturedScreenProps) {
  const step = SAID[fixture];
  const confirming: Confirming | null = step === undefined ? null : { step, ...stillConfirming };
  return (
    <RiskyActionSheet
      open
      title="gallery.remove_question"
      changes={['gallery.change_entries', 'gallery.change_kept']}
      reasons={[]}
      confirm="gallery.remove"
      proof={
        confirming === null
          ? { content: <ConfirmByPinView {...(UNLOCK[fixture] ?? BY_PIN)} {...ways} /> }
          : proofPart(confirming, nothing)
      }
      onConfirm={nothing}
      onClose={nothing}
    />
  );
}
const stillConfirming = {
  ...{ confirm: nothing, again: nothing, onRight: nothing, leave: nothing, lead: nothing },
};
