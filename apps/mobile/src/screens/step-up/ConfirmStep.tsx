import { MainButton, SecondaryButton } from '@/design-system/components/actions/buttons';
import type { RiskyActionSheetProps } from '@/design-system/components/actions/RiskyActionSheet';
import { Banner } from '@/design-system/components/feedback/Banner';
import { LoadingShape } from '@/design-system/components/feedback/LoadingShape';
import { appLock } from '@/services/app-lock';

import { CodeNeeded, PinEntry } from '../entry/PinEntry';
import { useUnlock, type Unlocking } from '../entry/useUnlock';

import type { Confirming, LeadsTo } from './useConfirmation';

type Proof = NonNullable<RiskyActionSheetProps<string>['proof']>;

/** The `proof` of the sheet. `onLead` closes the sheet, and then leads there. */
export function proofPart(
  confirming: Confirming,
  onLead: (to: LeadsTo) => void,
): Proof | undefined {
  const { step, onRight, again } = confirming;
  if (step.kind === 'pin') {
    return { content: <ConfirmByPin onRight={onRight} onCode={() => onLead('sign_in')} /> };
  }
  if (step.kind !== 'said') return undefined;
  const { words, leadsTo } = step;
  return {
    content: <Banner kind="error" words={words} testID="not-confirmed" />,
    action:
      leadsTo === undefined ? (
        <MainButton words="common.try_again" icon="retry" onPress={again} testID="confirm-again" />
      ) : (
        <MainButton
          words={leadsTo === 'sign_in' ? 'pin.with_code' : 'pin.set'}
          onPress={() => onLead(leadsTo)}
          testID={`confirm-${leadsTo}`}
        />
      ),
  };
}

interface ConfirmByPinProps {
  readonly onRight: () => void;
  readonly onCode: () => void;
}

function ConfirmByPin({ onRight, onCode }: ConfirmByPinProps) {
  const unlocking = useUnlock({ prompt: 'step_up.title', onRight });
  return (
    <ConfirmByPinView
      {...unlocking}
      onCode={onCode}
      onForgot={() => {
        appLock.forget();
        onCode();
      }}
    />
  );
}

export interface ConfirmByPinViewProps extends Unlocking {
  readonly onCode: () => void;
  readonly onForgot: () => void;
}

/** The PIN of the app, in the sheet of a risky action. */
export function ConfirmByPinView(props: ConfirmByPinViewProps) {
  const { standing, isSilent, onCode, onLookAgain } = props;
  if (isSilent) {
    return (
      <Banner
        kind="error"
        words="gate.keyStore.what"
        detail="gate.keyStore.what_to_do"
        action={{ words: 'common.try_again', onPress: onLookAgain }}
        testID="confirm-silent"
      />
    );
  }
  if (standing?.by === 'code') {
    return (
      <>
        <CodeNeeded />
        <SecondaryButton words="pin.with_code" onPress={onCode} testID="confirm-with-code" />
      </>
    );
  }
  if (standing?.by !== 'pin') return <LoadingShape rows={1} />;
  return <PinEntry {...props} label="step_up.enter_pin" length={standing.length} />;
}
