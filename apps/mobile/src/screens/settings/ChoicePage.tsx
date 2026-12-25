import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';

import { Banner } from '@/design-system/components/feedback/Banner';
import { InSight } from '@/design-system/components/structure/InSight';
import { TopBar } from '@/design-system/components/structure/TopBar';
import { ScreenStates } from '@/design-system/states/ScreenStates';
import type { TextKey } from '@/i18n';
import { useOffline } from '@/services/network-state';
import { settings, useSettings } from '@/services/settings';

/** What a page of choices is given besides what is chosen on it. */
export interface AroundChoices {
  /** False while the phone could not write a choice down. It then holds until the app closes. */
  readonly isKept: boolean;
  readonly onKeep: () => void;
  readonly offline: boolean;
  readonly onBack: () => void;
}

export function useAroundChoices(): AroundChoices {
  const router = useRouter();
  const { isKept } = useSettings();
  const offline = useOffline();
  return { isKept, onKeep: settings.keep, offline, onBack: () => router.back() };
}

/** One object, so that the page moves to the message once, when it comes. */
const TROUBLE = {};

function NotKept({ onKeep }: Pick<AroundChoices, 'onKeep'>) {
  return (
    <InSight look={TROUBLE}>
      <Banner
        kind="error"
        words="settings.not_kept"
        action={{ words: 'common.try_again', onPress: onKeep }}
        testID="not-kept"
      />
    </InSight>
  );
}

export interface ChoicePageProps extends AroundChoices {
  readonly title: TextKey;
  readonly testID: string;
  readonly children: ReactNode;
}

/** A page of Settings: what is chosen applies at once, so no button confirms it. */
export function ChoicePage(props: ChoicePageProps) {
  const { title, isKept, onKeep, offline, onBack, testID, children } = props;
  return (
    <ScreenStates
      state="ready"
      offline={offline}
      top={<TopBar title={title} onBack={onBack} />}
      notices={isKept ? null : <NotKept onKeep={onKeep} />}
      testID={testID}
    >
      {children}
    </ScreenStates>
  );
}
