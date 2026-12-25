import { useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';

import { AppText } from '@/design-system/base/AppText';
import { MainButton } from '@/design-system/components/actions/buttons';
import { BottomSheet } from '@/design-system/components/structure/BottomSheet';
import type { TooOldBannerProps } from '@/design-system/states/TooOldBanner';
import { useFormat } from '@/i18n';
import { useFlow } from '@/services/collection';
import { stopsNew, useUpdates } from '@/services/update-status';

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

/** Set where this app is too old for new households. The page says so, and begins none. */
export type TooOld = TooOldBannerProps | undefined;

/**
 * Add household, from Home, from Saved and from the list of drafts: the warning where it is due,
 * and then the form.
 */
export function useAddHousehold(open: () => void): {
  readonly add: () => void;
  readonly sheet: ReactNode;
  readonly tooOld: TooOld;
} {
  const flow = useFlow();
  const router = useRouter();
  const { status } = useUpdates();
  const [left, setLeft] = useState<number | null>(null);
  function goOn() {
    setLeft(null);
    open();
  }
  function add() {
    const low = flow.lowSpace();
    if (low === null) goOn();
    else setLeft(low);
  }
  return {
    add,
    sheet: <LowSpaceSheet left={left} onContinue={goOn} onClose={() => setLeft(null)} />,
    tooOld: stopsNew(status) ? { onUpdate: () => router.navigate('/update') } : undefined,
  };
}
