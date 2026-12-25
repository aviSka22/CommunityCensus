import { useIsFocused, useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/design-system/base/AppText';
import { Icon } from '@/design-system/base/Icon';
import { MainButton } from '@/design-system/components/actions/buttons';
import { Banner } from '@/design-system/components/feedback/Banner';
import { TopBar } from '@/design-system/components/structure/TopBar';
import { ScreenStates } from '@/design-system/states/ScreenStates';
import { space } from '@/design-system/tokens';
import type { TextKey } from '@/i18n';
import { appLock, useIsInFront } from '@/services/app-lock';
import { useOffline } from '@/services/network-state';

import { CodeNeeded, PinEntry } from './PinEntry';
import { SetPinScreen } from './SetPin';
import { useUnlock, type Unlocking } from './useUnlock';

/**
 * The phone's own question comes by itself, once, as soon as the page is before the member. Not
 * while a form lies over it, nor while the app is behind another one: there nobody has asked for
 * anything.
 */
function useAskOnce(isDue: boolean, ask: () => void): void {
  const [isFocused, isInFront] = [useIsFocused(), useIsInFront()];
  const hasAsked = useRef(false);
  useEffect(() => {
    if (!isDue || !isFocused || !isInFront || hasAsked.current) return;
    hasAsked.current = true;
    ask();
  });
}

/** What leads to the sign-in with a code, from wherever the PIN is asked for. */
export function useCodeInstead() {
  const router = useRouter();
  return {
    onCode: () => router.navigate('/mobile'),
    onForgot() {
      appLock.forget();
      router.navigate('/mobile');
    },
  };
}

/** In place of what is locked, at its own address, so that the member comes to the same page. */
export function UnlockScreen() {
  const router = useRouter();
  const unlocking = useUnlock({ prompt: 'lock.prompt' });
  const { standing } = unlocking;
  useAskOnce(standing?.by === 'phone', unlocking.onAsk);
  const ways = useCodeInstead();
  const offline = useOffline();
  const onBack = () => router.back();
  // Whoever has no screen lock and no PIN yet chooses one here, and goes on (EN5).
  if (standing?.by === 'new_pin') return <SetPinScreen title="pin.set" onBack={onBack} />;
  return <UnlockView {...unlocking} {...ways} offline={offline} onBack={onBack} />;
}

export interface UnlockViewProps extends Unlocking {
  readonly title?: TextKey;
  readonly label?: TextKey;
  readonly offline: boolean;
  readonly onForgot: () => void;
  readonly onCode: () => void;
  readonly onBack: () => void;
}

/** It works with no network. Only a sign-in with a code needs one, and says so. */
export function UnlockView(props: UnlockViewProps) {
  const { title = 'lock.title', label = 'pin.enter', standing, isSilent, problem } = props;
  const { offline, onAsk, onCode, onLookAgain, onBack } = props;
  const by = standing?.by;

  function action() {
    if (by === 'phone') {
      return <MainButton words="lock.title" icon="lock" onPress={onAsk} testID="unlock" />;
    }
    if (by === 'code') {
      return <MainButton words="pin.with_code" onPress={onCode} testID="sign-in-with-code" />;
    }
    return undefined;
  }
  function content() {
    if (standing?.by === 'pin') {
      return <PinEntry {...props} label={label} length={standing.length} />;
    }
    if (by === 'code') return <CodeNeeded />;
    return (
      <>
        <View style={styles.why}>
          <Icon name="lock" tone="brand" />
          <AppText words="lock.why" align="center" />
        </View>
        {problem === undefined ? null : (
          <Banner kind="error" words={problem} detail="lock.collecting" testID="not-unlocked" />
        )}
      </>
    );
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
      offlineWords={by === 'code' ? 'state.needs_network' : undefined}
      top={<TopBar title={title} onBack={onBack} />}
      action={action()}
      testID="unlock-page"
    >
      {content()}
    </ScreenStates>
  );
}

const styles = StyleSheet.create({
  why: { alignItems: 'center', gap: space.lg, paddingVertical: space.xxl },
});
