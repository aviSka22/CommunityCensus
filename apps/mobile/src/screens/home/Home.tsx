import { useRouter } from 'expo-router';
import { useEffect } from 'react';

import { AppText } from '@/design-system/base/AppText';
import {
  MainButton,
  SecondaryButton,
  TextButton,
} from '@/design-system/components/actions/buttons';
import { ShortNotice } from '@/design-system/components/feedback/ShortNotice';
import { TopBar } from '@/design-system/components/structure/TopBar';
import { ScreenStates } from '@/design-system/states/ScreenStates';
import { AppTabs } from '@/navigation/tabs';
import { useAddHousehold } from '@/screens/collection/LowSpace';
import { appOpen } from '@/services/app-open';
import { useCollection, useFlow } from '@/services/collection';
import { useCounted, type Counted } from '@/services/entries';
import { useOffline } from '@/services/network-state';
import { sending, useSending, type Progress } from '@/services/sending';

import { HOME_SLOTS, type HomeSlots } from './slots';
import { Attention, SyncStatus } from './SyncStatus';

export function HomeScreen() {
  const router = useRouter();
  const { readAgain, ...counted } = useCounted();
  const flow = useFlow();
  const { add, sheet } = useAddHousehold(() => {
    void flow.start();
    router.push('/household');
  });
  const isCounted = counted.state === 'ready';
  useEffect(() => {
    if (!isCounted) return;
    const frame = requestAnimationFrame(() => appOpen.drawn());
    return () => cancelAnimationFrame(frame);
  }, [isCounted]);
  return (
    <>
      <HomeView
        counted={counted}
        progress={useSending()}
        isDeclined={useCollection().isDeclined}
        offline={useOffline()}
        onAdd={add}
        onReadAgain={readAgain}
        onSync={() => void sending.syncNow()}
        onSignInAgain={() => router.push('/mobile')}
        slots={HOME_SLOTS}
      />
      {sheet}
    </>
  );
}

export interface HomeViewProps {
  readonly counted: Counted;
  readonly progress: Progress;
  /** The last family did not agree to be counted. */
  readonly isDeclined: boolean;
  readonly offline: boolean;
  readonly onAdd: () => void;
  readonly onReadAgain: () => void;
  readonly onSync: () => void;
  readonly onSignInAgain: () => void;
  readonly slots: HomeSlots;
}

const NOTHING = { all: 0, waiting: 0, stuck: 0 };

/** Two buttons and up to three lines. S18's package 18-H gives Home its profile row and its counts. */
export function HomeView(props: HomeViewProps) {
  const { counted, progress, isDeclined, offline, slots } = props;
  const { onAdd, onReadAgain, onSync, onSignInAgain } = props;
  const { all, waiting, stuck } = counted.state === 'ready' ? counted : NOTHING;
  const isNone = counted.state === 'ready' && all === 0;
  return (
    <ScreenStates
      // What was noted is said also where there is no family yet.
      state={isNone && !isDeclined ? 'empty' : counted.state}
      empty={{ words: 'home.none' }}
      error={{ what: 'home.unread', keptSafe: 'home.unread_safe', onRetry: onReadAgain }}
      offline={offline}
      notices={
        <>
          {slots.announcement}
          {slots.banner}
        </>
      }
      top={
        <TopBar
          title="app.name"
          trailing={
            <TextButton
              words="entry.sign_in_again"
              onPress={onSignInAgain}
              testID="sign-in-again"
            />
          }
        />
      }
      action={
        <>
          <MainButton words="home.add" icon="add" onPress={onAdd} testID="add-household" />
          {slots.secondButton}
          {isNone ? null : (
            <SecondaryButton
              words={offline ? 'home.sync.needs_network' : 'home.sync.now'}
              onPress={onSync}
              busy={progress.isSending}
              disabled={offline}
              testID="sync-now"
            />
          )}
        </>
      }
      tabs={<AppTabs selected="home" />}
      testID="home"
    >
      {isDeclined ? (
        <ShortNotice kind="success" words="declined.noted" testID="nothing-stored" />
      ) : null}
      <AppText
        words={isNone ? 'home.none' : { key: 'home.on_this_phone', count: all }}
        role="heading"
        testID="home-count"
      />
      {isNone ? null : (
        <SyncStatus
          waiting={waiting}
          progress={progress}
          offline={offline}
          onSync={onSync}
          onSignInAgain={onSignInAgain}
        />
      )}
      {stuck === 0 ? null : <Attention count={stuck} />}
    </ScreenStates>
  );
}
