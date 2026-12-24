import { useState } from 'react';

import { MainButton } from '@/design-system/components/actions/buttons';
import { RiskyActionSheet } from '@/design-system/components/actions/RiskyActionSheet';
import { ShortNotice } from '@/design-system/components/feedback/ShortNotice';
import { Screen } from '@/design-system/components/structure/Screen';
import { TopBar } from '@/design-system/components/structure/TopBar';
import { proofPart } from '@/screens/step-up/ConfirmStep';
import { useConfirmation } from '@/screens/step-up/useConfirmation';
import { stepUp } from '@/services/step-up';

import { tellDriver } from '../to-driver';

/**
 * Test builds only: a risky action that changes nothing. The server takes it on every environment
 * but the live one, and only with a proof (S19). It shows how a page confirms: `useConfirmation`,
 * and `proofPart` in the sheet.
 */
export function ProbeScreen() {
  const [isOpen, setIsOpen] = useState(false);
  const [done, setDone] = useState(0);
  const confirming = useConfirmation();
  function close() {
    confirming.leave();
    setIsOpen(false);
  }
  return (
    <Screen
      top={<TopBar title="self_check.probe" />}
      action={
        <MainButton
          words="self_check.probe"
          onPress={() => setIsOpen(true)}
          testID="open-probe-sheet"
        />
      }
      testID="step-up-probe"
    >
      {done === 0 ? null : (
        <ShortNotice kind="success" words="self_check.probe_taken" testID={`probe-taken-${done}`} />
      )}
      <RiskyActionSheet
        open={isOpen}
        title="self_check.probe"
        changes={['self_check.probe_changes']}
        reasons={[{ id: 'test', words: 'self_check.probe_reason' }]}
        confirm="self_check.probe_send"
        busy={confirming.step.kind === 'busy'}
        proof={proofPart(confirming, (to) => {
          setIsOpen(false);
          confirming.lead(to);
        })}
        onConfirm={(reason) =>
          confirming.confirm(
            stepUp.action('post', '/v1/step-up/probe', { body: { reason } }),
            () => {
              tellDriver('probe taken');
              setDone((times) => times + 1);
              setIsOpen(false);
            },
          )
        }
        onClose={close}
      />
    </Screen>
  );
}
