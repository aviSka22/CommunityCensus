import { useContext, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Banner } from '../components/feedback/Banner';
import { EmptyState, type EmptyStateProps } from '../components/feedback/EmptyState';
import { Screen, type ScreenProps } from '../components/structure/Screen';
import { space } from '../tokens';

import { ErrorState, type ErrorStateProps } from './ErrorState';
import { ForcedStateContext, type ShownState } from './forced-state';
import { LoadingState } from './LoadingState';
import { OfflineStrip } from './OfflineStrip';

/** Which of its states a screen is in. `ready` also stands for the success of its own act. */
export type ScreenState = 'loading' | 'empty' | 'error' | 'ready';

interface Shown {
  readonly state: ScreenState;
  readonly offline: boolean;
  readonly tooOld?: { readonly onUpdate: () => void };
}

function asForced(forced: ShownState): Shown {
  return {
    state: forced === 'offline' || forced === 'too_old' ? 'ready' : forced,
    offline: forced === 'offline',
    tooOld: forced === 'too_old' ? { onUpdate: () => undefined } : undefined,
  };
}

export interface ScreenStatesProps extends Omit<ScreenProps, 'strip'> {
  readonly state: ScreenState;
  /** Where there is nothing to show yet. Left out only where that cannot be. */
  readonly empty?: EmptyStateProps;
  readonly error: ErrorStateProps;
  readonly offline: boolean;
  /** Set where an old app stops something: new entries only, never sending (PA-34). */
  readonly tooOld?: { readonly onUpdate: () => void };
}

/** The frame of a screen that says what it shows in each state, so that none is forgotten. */
export function ScreenStates({
  state: ownState,
  empty,
  error,
  offline: isOffline,
  tooOld: isTooOld,
  children,
  ...screen
}: ScreenStatesProps) {
  const forced = useContext(ForcedStateContext);
  const { state, offline, tooOld } =
    forced === null ? { state: ownState, offline: isOffline, tooOld: isTooOld } : asForced(forced);

  function content(): ReactNode {
    if (state === 'loading') return <LoadingState />;
    if (state === 'error') return <ErrorState {...error} />;
    if (state === 'empty' && empty !== undefined) return <EmptyState {...empty} />;
    return children;
  }
  return (
    <Screen {...screen} strip={offline ? <OfflineStrip /> : undefined}>
      {tooOld === undefined ? null : (
        <View style={styles.tooOld}>
          <Banner
            kind="waiting"
            words="state.too_old"
            detail="state.too_old_safe"
            action={{ words: 'state.update', onPress: tooOld.onUpdate }}
            testID="state-too-old"
          />
        </View>
      )}
      {content()}
    </Screen>
  );
}

const styles = StyleSheet.create({ tooOld: { paddingBottom: space.lg } });
