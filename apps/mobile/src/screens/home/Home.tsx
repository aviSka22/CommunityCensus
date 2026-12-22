import { useRouter } from 'expo-router';

import { AppText } from '@/design-system/base/AppText';
import { MainButton, TextButton } from '@/design-system/components/actions/buttons';
import { ShortNotice } from '@/design-system/components/feedback/ShortNotice';
import { TopBar } from '@/design-system/components/structure/TopBar';
import { ScreenStates } from '@/design-system/states/ScreenStates';
import { useAddHousehold } from '@/screens/collection/LowSpace';
import { useCollection } from '@/services/collection';
import { useWaiting, type Waiting } from '@/services/entries';
import { useOffline } from '@/services/network-state';

export function HomeScreen() {
  const router = useRouter();
  const { readAgain, ...waiting } = useWaiting();
  const { add, sheet } = useAddHousehold(() => router.push('/household'));
  return (
    <>
      <HomeView
        waiting={waiting}
        isDeclined={useCollection().isDeclined}
        offline={useOffline()}
        onAdd={add}
        onReadAgain={readAgain}
        onSignInAgain={() => router.push('/mobile')}
      />
      {sheet}
    </>
  );
}

export interface HomeViewProps {
  readonly waiting: Waiting;
  /** The last family did not agree to be counted. */
  readonly isDeclined: boolean;
  readonly offline: boolean;
  readonly onAdd: () => void;
  readonly onReadAgain: () => void;
  readonly onSignInAgain: () => void;
}

/** One button and one line. S18 gives Home its profile row, its counts and the tabs. */
export function HomeView(props: HomeViewProps) {
  const { waiting, isDeclined, offline, onAdd, onReadAgain, onSignInAgain } = props;
  const count = waiting.state === 'ready' ? waiting.count : 0;
  // What was not stored is said also where there is no family yet.
  const isEmpty = waiting.state === 'ready' && count === 0 && !isDeclined;
  return (
    <ScreenStates
      state={isEmpty ? 'empty' : waiting.state}
      empty={{ words: 'home.none' }}
      error={{ what: 'home.unread', keptSafe: 'home.unread_safe', onRetry: onReadAgain }}
      offline={offline}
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
      action={<MainButton words="home.add" icon="add" onPress={onAdd} testID="add-household" />}
      testID="home"
    >
      {isDeclined ? (
        <ShortNotice kind="information" words="home.nothing_stored" testID="nothing-stored" />
      ) : null}
      <AppText
        words={count === 0 ? 'home.none' : { key: 'home.on_this_phone', count }}
        role="heading"
        testID="home-count"
      />
    </ScreenStates>
  );
}
