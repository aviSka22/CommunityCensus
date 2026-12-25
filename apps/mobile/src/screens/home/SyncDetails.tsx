import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/design-system/base/AppText';
import { Icon } from '@/design-system/base/Icon';
import { MainButton } from '@/design-system/components/actions/buttons';
import { Banner } from '@/design-system/components/feedback/Banner';
import { STATUS } from '@/design-system/components/feedback/StatusPill';
import { TopBar } from '@/design-system/components/structure/TopBar';
import { ScreenStates } from '@/design-system/states/ScreenStates';
import { useAppearance } from '@/design-system/theme/appearance';
import { shape, space } from '@/design-system/tokens';
import { useFormat, type TextKey, type Words } from '@/i18n';
import { StateWord } from '@/screens/entries/StateWord';
import { memberWord, useEntries, type Read } from '@/services/entries';
import {
  lastAnswerOf,
  readSyncDetails,
  type LastAnswer,
  type SyncDetails,
} from '@/services/entries/pages';
import { flagsOf } from '@/services/entries/read';
import { useOffline } from '@/services/network-state';
import {
  sending,
  useSending,
  useSyncStatus,
  type Progress,
  type SyncStatus,
} from '@/services/sending';
import { whyNotSent, type Waits, type WhyNotSent } from '@/services/sending/why';

import { lineOf } from './sync-line';

/** From the waiting line on Home, and from the reminder to sync (S19). */
export function SyncDetailsScreen() {
  const router = useRouter();
  const { readAgain, ...details } = useEntries(readSyncDetails);
  return (
    <SyncDetailsView
      details={details}
      progress={useSending()}
      status={useSyncStatus()}
      offline={useOffline()}
      onSync={() => void sending.syncNow()}
      onSignInAgain={() => router.navigate('/mobile')}
      onReadAgain={readAgain}
      onBack={() => router.back()}
    />
  );
}

export interface SyncDetailsViewProps {
  readonly details: Read<SyncDetails>;
  readonly progress: Progress;
  readonly status: Waits & Pick<SyncStatus, 'isRunning' | 'inFlight' | 'nextRunAt'>;
  readonly offline: boolean;
  readonly onSync: () => void;
  readonly onSignInAgain: () => void;
  readonly onReadAgain: () => void;
  readonly onBack: () => void;
}

/** The reference, the state and one line: a little less than they are at the smallest text size. */
const LOWEST_ROW = 96;

const NOTHING: SyncDetails = { waiting: 0, lastSyncAt: null, records: [], kept: 0 };

/** What is on this phone alone, why, and one button that sends it. It names no family. */
export function SyncDetailsView(props: SyncDetailsViewProps) {
  const { details, progress, status, offline } = props;
  const { onSync, onSignInAgain, onReadAgain, onBack } = props;
  const { records, ...counts } = details.state === 'ready' ? details.read : NOTHING;
  return (
    <ScreenStates
      state={details.state}
      error={{ what: 'home.unread', keptSafe: 'home.unread_safe', onRetry: onReadAgain }}
      offline={offline}
      top={<TopBar title="syncDetails.title" onBack={onBack} />}
      action={
        <MainButton
          words={offline ? 'syncDetails.with_network' : 'home.sync.now'}
          onPress={onSync}
          busy={status.isRunning}
          disabled={offline}
          testID="sync-now"
        />
      }
      rows={{
        keys: records.map(({ id }) => id),
        lowest: LOWEST_ROW,
        draw: (at) => {
          const record = records[at];
          if (record === undefined) return null;
          const isInFlight = status.inFlight.includes(record.id);
          return <WaitingRow {...{ record, isInFlight, offline }} number={at + 1} />;
        },
      }}
      testID="sync-details"
    >
      <Summary
        {...counts}
        isSending={progress.isSending}
        why={whyNotSent(progress, status, offline)}
        nextRunAt={offline || status.isRunning ? null : status.nextRunAt}
        onSignInAgain={onSignInAgain}
      />
    </ScreenStates>
  );
}

/** What is said of each reason. A sign-in has a button of its own. */
const WHY: Readonly<Record<WhyNotSent, TextKey>> = {
  sign_in: 'home.sync.sign_in',
  check_date: 'home.sync.check_date',
  busy: 'syncDetails.busy',
  no_answer: 'syncDetails.no_answer',
  failed: 'home.sync.failed',
};

interface SummaryProps extends Omit<SyncDetails, 'records'> {
  readonly isSending: boolean;
  readonly why: WhyNotSent | null;
  readonly nextRunAt: string | null;
  readonly onSignInAgain: () => void;
}

function Summary(props: SummaryProps) {
  const { waiting, lastSyncAt, kept, isSending, why, nextRunAt, onSignInAgain } = props;
  const { stacks } = useAppearance();
  const format = useFormat();
  const at = (moment: string) => format.dateTime(new Date(moment));
  const { status, title } = lineOf(waiting, isSending);
  const { icon, tone } = STATUS[status];
  // Of households that are all sent there is nothing to say but that a sign-in is asked for (PA-34).
  const reason = waiting > 0 || why === 'sign_in' ? why : null;
  return (
    <>
      <View style={stacks ? styles.stacked : styles.line}>
        <Icon name={icon} tone={tone} />
        <View style={!stacks && styles.words}>
          <AppText words={title} role="heading" live="polite" testID="sync-state" />
        </View>
      </View>
      <AppText
        words={
          lastSyncAt === null
            ? 'syncDetails.nothing_yet'
            : { key: 'home.last_sync', values: { when: at(lastSyncAt) } }
        }
        testID="last-sync"
      />
      {reason === null ? null : (
        <Banner
          kind={reason === 'check_date' || reason === 'failed' ? 'error' : 'waiting'}
          words={WHY[reason]}
          detail="home.sync.failed_safe"
          action={
            reason === 'sign_in'
              ? { words: 'entry.sign_in_again', onPress: onSignInAgain }
              : undefined
          }
          testID={`why-${reason}`}
        />
      )}
      {nextRunAt === null || waiting === 0 ? null : (
        <AppText
          words={{ key: 'syncDetails.next', values: { when: at(nextRunAt) } }}
          testID="next-try"
        />
      )}
      {kept === 0 ? null : (
        <AppText words={{ key: 'syncDetails.kept', count: kept }} testID="kept-waiting" />
      )}
    </>
  );
}

const ANSWER: Readonly<Record<LastAnswer, TextKey>> = {
  no_answer: 'syncDetails.no_answer',
  busy: 'syncDetails.busy',
  sign_in: 'home.sync.sign_in',
  not_taken: 'syncDetails.not_taken',
};

interface WaitingRowProps {
  readonly record: SyncDetails['records'][number];
  readonly isInFlight: boolean;
  readonly offline: boolean;
  /** From 1. */
  readonly number: number;
}

/** One household by its reference: whoever looks on reads no name. */
function WaitingRow({ record, isInFlight, offline, number }: WaitingRowProps) {
  const { color } = useAppearance();
  const format = useFormat();
  const { reference, state, attempts, isOpen } = record;
  const lines: Words[] = [];
  if (isOpen) lines.push('syncDetails.being_changed');
  if (attempts === null) lines.push('syncDetails.not_tried');
  else {
    lines.push({ key: 'syncDetails.tried', count: attempts.count });
    // While it is on its way, how it went last is no news.
    if (!isInFlight) {
      const answer = lastAnswerOf(attempts.lastAnswer);
      if (answer !== null) lines.push(ANSWER[answer]);
      // Without a network it goes when there is one, and at no hour.
      if (attempts.nextAt !== null && !offline) {
        const when = format.dateTime(new Date(attempts.nextAt));
        lines.push({ key: 'syncDetails.next', values: { when } });
      }
    }
  }
  return (
    <View style={[styles.row, { borderTopColor: color.border }]} testID={`waiting-${number}`}>
      <AppText words={{ text: reference }} role="labelStrong" />
      <StateWord {...memberWord(isInFlight ? 'sending' : state, flagsOf(record))} />
      {lines.map((words, at) => (
        <AppText key={at} words={words} tone="textSecondary" />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  // "Sending now" in Kannada needs the whole width at 200 percent.
  stacked: { gap: space.xs },
  words: { flex: 1 },
  row: {
    alignItems: 'flex-start',
    gap: space.xs,
    paddingVertical: space.md,
    borderTopWidth: shape.border,
  },
});
