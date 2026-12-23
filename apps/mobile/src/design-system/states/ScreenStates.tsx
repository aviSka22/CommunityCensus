import { useContext, type ReactNode } from 'react';

import type { Words } from '@/i18n';

import { Banner } from '../components/feedback/Banner';
import { EmptyState, type EmptyStateProps } from '../components/feedback/EmptyState';
import { Screen, type ScreenProps } from '../components/structure/Screen';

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
  /** How many rows the shape has that stands while the screen loads. */
  readonly loadingRows?: number;
  /** Where there is nothing to show yet. Left out only where that cannot be. */
  readonly empty?: EmptyStateProps;
  /** Left out only where the screen loads nothing, and a refused act is said beside its field. */
  readonly error?: ErrorStateProps;
  readonly offline: boolean;
  /** For a screen that needs the network. The usual words say that collecting goes on. */
  readonly offlineWords?: Words;
  /** Set where an old app stops something: new entries only, never sending (PA-34). */
  readonly tooOld?: { readonly onUpdate: () => void };
  /** What the member should see first, whatever the state of what stands below it. */
  readonly notices?: ReactNode;
}

/** The frame of a screen that says what it shows in each state, so that none is forgotten. */
export function ScreenStates({
  state: ownState,
  loadingRows,
  empty,
  error,
  offline: isOffline,
  offlineWords,
  tooOld: isTooOld,
  notices,
  rows,
  children,
  ...screen
}: ScreenStatesProps) {
  const forced = useContext(ForcedStateContext);
  const { state, offline, tooOld } =
    forced === null ? { state: ownState, offline: isOffline, tooOld: isTooOld } : asForced(forced);

  function content(): ReactNode {
    if (state === 'loading') return <LoadingState rows={loadingRows} />;
    if (state === 'error' && error !== undefined) return <ErrorState {...error} />;
    if (state === 'empty' && empty !== undefined) return <EmptyState {...empty} />;
    return children;
  }
  return (
    <Screen
      {...screen}
      strip={offline ? <OfflineStrip words={offlineWords} /> : undefined}
      rows={state === 'ready' ? rows : undefined}
    >
      {tooOld === undefined ? null : (
        <Banner
          kind="waiting"
          words="state.too_old"
          detail="state.too_old_safe"
          action={{ words: 'state.update', onPress: tooOld.onUpdate }}
          testID="state-too-old"
        />
      )}
      {notices}
      {content()}
    </Screen>
  );
}
