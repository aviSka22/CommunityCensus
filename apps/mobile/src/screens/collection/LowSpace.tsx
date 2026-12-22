import { useState, type ReactNode } from 'react';

import { AppText } from '@/design-system/base/AppText';
import { MainButton } from '@/design-system/components/actions/buttons';
import { BottomSheet } from '@/design-system/components/structure/BottomSheet';
import { useFormat } from '@/i18n';
import { collection } from '@/services/collection';

export interface LowSpaceSheetProps {
  /** Bytes. Null while there is enough. */
  readonly left: number | null;
  readonly onContinue: () => void;
  readonly onClose: () => void;
}

/** A warning before the form opens. It never stops a member from collecting. */
export function LowSpaceSheet({ left, onContinue, onClose }: LowSpaceSheetProps) {
  const format = useFormat();
  const megabytes = format.number(Math.floor((left ?? 0) / 1_000_000));
  return (
    <BottomSheet
      open={left !== null}
      title="space.low"
      onClose={onClose}
      hasOneButton
      action={<MainButton words="common.continue" onPress={onContinue} testID="continue-anyway" />}
      testID="low-space"
    >
      <AppText words={{ key: 'space.low_left', values: { left: megabytes } }} />
    </BottomSheet>
  );
}

/** Add household, from Home and from Saved: the warning where it is due, and then the form. */
export function useAddHousehold(onOpen?: () => void): {
  readonly add: () => void;
  readonly sheet: ReactNode;
} {
  const [left, setLeft] = useState<number | null>(null);
  function open() {
    setLeft(null);
    void collection.start();
    onOpen?.();
  }
  function add() {
    const low = collection.lowSpace();
    if (low === null) open();
    else setLeft(low);
  }
  return {
    add,
    sheet: <LowSpaceSheet left={left} onContinue={open} onClose={() => setLeft(null)} />,
  };
}
