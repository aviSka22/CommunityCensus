import { useRouter, type Href } from 'expo-router';
import { useEffect } from 'react';

import { AppText } from '@/design-system/base/AppText';
import { Icon } from '@/design-system/base/Icon';
import { MainButton } from '@/design-system/components/actions/buttons';
import { ShortNotice } from '@/design-system/components/feedback/ShortNotice';
import { STATUS, type Status } from '@/design-system/components/feedback/StatusPill';
import { ListRow } from '@/design-system/components/structure/ListRow';
import { TopBar } from '@/design-system/components/structure/TopBar';
import { ScreenStates } from '@/design-system/states/ScreenStates';
import { useFormat, type Words } from '@/i18n';
import { AppTabs } from '@/navigation/tabs';
import { useAddHousehold, type TooOld } from '@/screens/collection/LowSpace';
import { appOpen } from '@/services/app-open';
import { useAuth } from '@/services/auth';
import { useFlow, useIsDeclined } from '@/services/collection';
import { useEntries, type Read } from '@/services/entries';
import { readHome, type HomeCounts } from '@/services/entries/pages';
import { useOffline } from '@/services/network-state';
import { useElsewhere } from '@/services/own-entries';
import { useSending, useSyncStatus, type Progress } from '@/services/sending';
import { whyNotSent, type Waits } from '@/services/sending/why';
import { useUpdates, type UpdateStatus } from '@/services/update-status';

import { ProfileRow } from './ProfileRow';
import { SendingNotice } from './SendingNotice';
import { HOME_SLOTS, type HomeSlots } from './slots';
import { lineOf } from './sync-line';
import { UpdateNotice } from './UpdateNotice';

/** Those that need attention, in the list of My entries. */
const NEED_ATTENTION: Href = { pathname: '/entries', params: { chip: 'needs_attention' } };

export function HomeScreen() {
  const router = useRouter();
  const { readAgain, ...counted } = useEntries(readHome);
  const flow = useFlow();
  const { add, sheet, tooOld } = useAddHousehold(() => {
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
        elsewhere={useElsewhere()}
        name={useAuth().name}
        progress={useSending()}
        status={useSyncStatus()}
        update={useUpdates().status}
        tooOld={tooOld}
        isDeclined={useIsDeclined()}
        offline={useOffline()}
        onAdd={add}
        onReadAgain={readAgain}
        // Not `push`: a row that is tapped again before its page stands there opens no second one.
        onOpen={(page) => router.navigate(page)}
        slots={HOME_SLOTS}
      />
      {sheet}
    </>
  );
}

export interface HomeViewProps {
  readonly counted: Read<HomeCounts>;
  /** How many more households of the member the server has, as far as it has said (S18). */
  readonly elsewhere: number;
  /** Of who is signed in. */
  readonly name: string | null;
  readonly progress: Progress;
  readonly status: Waits;
  readonly update: UpdateStatus;
  readonly tooOld: TooOld;
  /** The last family did not agree to be counted. */
  readonly isDeclined: boolean;
  readonly offline: boolean;
  readonly onAdd: () => void;
  readonly onReadAgain: () => void;
  readonly onOpen: (page: Href) => void;
  readonly slots: HomeSlots;
}

/** Where every household begins. It names the member and no family: anybody may be looking on. */
export function HomeView(props: HomeViewProps) {
  const { counted, elsewhere, name, progress, status, update, tooOld, offline, slots } = props;
  const { isDeclined, onAdd, onReadAgain, onOpen } = props;
  const counts = counted.state === 'ready' ? counted.read : null;
  const isNone = counts?.own === 0 && elsewhere === 0;
  // What was noted, and what waits here for others, is said also where there is no family yet.
  const hasMoreToSay = isDeclined || (counts?.othersWaiting ?? 0) > 0;
  return (
    <ScreenStates
      state={isNone && !hasMoreToSay ? 'empty' : counted.state}
      empty={{ words: 'home.none' }}
      error={{ what: 'home.unread', keptSafe: 'home.unread_safe', onRetry: onReadAgain }}
      offline={offline}
      tooOld={tooOld}
      notices={
        <>
          {slots.announcement}
          {slots.banner}
          <SendingNotice why={whyNotSent(progress, status, offline)} onOpen={onOpen} />
          <UpdateNotice status={update} onUpdate={() => onOpen('/update')} />
          <ProfileRow name={name} onPress={() => onOpen('/settings')} />
        </>
      }
      top={<TopBar title="app.name" />}
      action={
        <>
          <MainButton
            words="home.add"
            icon="add"
            onPress={onAdd}
            disabled={tooOld !== undefined}
            testID="add-household"
          />
          {slots.secondButton}
        </>
      }
      tabs={<AppTabs selected="home" />}
      testID="home"
    >
      {isDeclined ? (
        <ShortNotice kind="success" words="declined.noted" testID="nothing-stored" />
      ) : null}
      {counts === null ? null : (
        <Counts {...counts} {...{ elsewhere, onOpen }} isSending={progress.isSending} />
      )}
    </ScreenStates>
  );
}

interface CountsProps extends HomeCounts, Pick<HomeViewProps, 'elsewhere'> {
  readonly isSending: boolean;
  readonly onOpen: (page: Href) => void;
}

function Counts(props: CountsProps) {
  const { own, waiting, needAttention, lastSyncAt, othersWaiting } = props;
  const { elsewhere, isSending, onOpen } = props;
  const all = own + elsewhere;
  const format = useFormat();
  const lastSync = lastSyncAt === null ? undefined : format.dateTime(new Date(lastSyncAt));
  return (
    <>
      <AppText
        words={all === 0 ? 'home.none' : { key: 'home.thanks', count: all }}
        role="heading"
        testID="home-count"
      />
      {needAttention === 0 ? null : (
        <StatusRow
          status="needsAttention"
          title={{ key: 'home.attention', count: needAttention }}
          onPress={() => onOpen(NEED_ATTENTION)}
          testID="home-attention"
        />
      )}
      {/* Of those that the server alone has there is nothing to send. */}
      {own === 0 ? null : (
        <StatusRow
          {...lineOf(waiting, isSending)}
          detail={
            lastSync === undefined
              ? undefined
              : { key: 'home.last_sync', values: { when: lastSync } }
          }
          onPress={() => onOpen('/sync-details')}
          testID="sync-status"
        />
      )}
      {othersWaiting === 0 ? null : (
        <AppText
          words={{ key: 'home.others', count: othersWaiting }}
          tone="textSecondary"
          testID="others-waiting"
        />
      )}
    </>
  );
}

interface StatusRowProps {
  readonly status: Status;
  readonly title: Words;
  readonly detail?: Words;
  readonly onPress: () => void;
  readonly testID: string;
}

function StatusRow({ status, ...row }: StatusRowProps) {
  const { icon, tone } = STATUS[status];
  return <ListRow {...row} leading={<Icon name={icon} tone={tone} />} />;
}
