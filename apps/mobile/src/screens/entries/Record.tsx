import { useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';

import { AppText } from '@/design-system/base/AppText';
import {
  MainButton,
  SecondaryButton,
  WarningButton,
} from '@/design-system/components/actions/buttons';
import { Banner, type BannerProps } from '@/design-system/components/feedback/Banner';
import { Dialog } from '@/design-system/components/structure/Dialog';
import { Questions } from '@/design-system/components/structure/Questions';
import { TopBar } from '@/design-system/components/structure/TopBar';
import { ScreenStates } from '@/design-system/states/ScreenStates';
import { useAppearance } from '@/design-system/theme/appearance';
import { useFormat, useLanguage, type TextKey, type Words } from '@/i18n';
import { AnswerLines } from '@/screens/collection/AnswerLines';
import { useFlow } from '@/services/collection';
import type { Read } from '@/services/entries';
import {
  changeRecord,
  giveUpChange,
  leaveChange,
  useRecord,
  type BegunChange,
  type OpenedRecord,
} from '@/services/entries/my-entries';
import { pageTiming } from '@/services/entries/page-timing';
import { useOffline } from '@/services/network-state';
import { placeLine } from '@/services/places/place';
import { useSyncStatus } from '@/services/sending';

import { StateWord } from './StateWord';

/** What the member asked for and did not get. */
export type RecordTrouble = Exclude<BegunChange, 'open'> | 'not_given_up';
/** What the phone is about to do for the member. */
type Doing = 'change' | 'give_up' | null;

/**
 * One saved household: the Record view, which is also the held or returned record of the screen
 * map. It stands in the folder that S19's app lock guards. The lock can take it away at any
 * moment and draw it anew, so all that it is about is the ID in its address.
 */
export function RecordScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const flow = useFlow();
  const isInFront = useIsFocused();
  const { readAgain, ...record } = useRecord(id, isInFront);
  const read = record.state === 'ready' ? record.read : null;
  useEffect(() => {
    if (read === null) return;
    const frame = requestAnimationFrame(() => pageTiming.drawn());
    return () => cancelAnimationFrame(frame);
  }, [read]);
  const [doing, setDoing] = useState<Doing>(null);
  const [trouble, setTrouble] = useState<RecordTrouble | null>(null);
  // Whoever has gone elsewhere, while a request was waited for, is not led into a form.
  const isHere = useRef(false);
  useEffect(() => {
    isHere.current = isInFront;
    return () => {
      isHere.current = false;
    };
  }, [isInFront]);

  /** The form lies over this page, and leads back to it. */
  function goOn() {
    void flow.resume(id);
    router.push({ pathname: '/household', params: { over: 'record' } });
  }
  async function change() {
    setTrouble(null);
    setDoing('change');
    const became = await changeRecord(id);
    if (became !== 'open') {
      setTrouble(became);
      readAgain();
    } else if (isHere.current) goOn();
    // Nothing was changed yet, and nobody would find it: the household goes on waiting to be sent.
    else await leaveChange(id);
    setDoing(null);
  }
  async function giveUp() {
    setTrouble(null);
    setDoing('give_up');
    setTrouble((await giveUpChange(id)) ? null : 'not_given_up');
    readAgain();
    setDoing(null);
  }
  return (
    <RecordView
      record={record}
      isInFlight={useSyncStatus().inFlight.includes(id)}
      doing={doing}
      trouble={trouble}
      offline={useOffline()}
      onChange={() => void change()}
      onGoOn={goOn}
      onGiveUp={() => void giveUp()}
      onReadAgain={readAgain}
      onBack={() => router.back()}
    />
  );
}

export interface RecordViewProps {
  /** `read` is null where this phone holds no such household. */
  readonly record: Read<OpenedRecord | null>;
  /** It is in a request now. */
  readonly isInFlight: boolean;
  readonly doing: Doing;
  readonly trouble: RecordTrouble | null;
  readonly offline: boolean;
  readonly onChange: () => void;
  /** To the change that is open. */
  readonly onGoOn: () => void;
  /** Asked before by the dialog that names the family. */
  readonly onGiveUp: () => void;
  readonly onReadAgain: () => void;
  readonly onBack: () => void;
}

export function RecordView(props: RecordViewProps) {
  const { record, trouble, offline, onGiveUp, onReadAgain, onBack } = props;
  const [isAsked, setAsked] = useState(false);
  const read = record.state === 'ready' ? record.read : null;
  return (
    <>
      <ScreenStates
        state={record.state === 'ready' && read === null ? 'empty' : record.state}
        empty={{ words: 'record.not_here' }}
        error={{ what: 'record.unread', keptSafe: 'record.unread_safe', onRetry: onReadAgain }}
        offline={offline}
        top={<TopBar title="glossary.household" onBack={onBack} />}
        action={read === null ? undefined : actionsOf(read, props, () => setAsked(true))}
        testID="record"
      >
        {read === null ? null : <Household record={read} trouble={trouble} />}
      </ScreenStates>
      {read === null || !isAsked ? null : (
        <GiveUpQuestion
          name={nameOf(read)}
          onGiveUp={() => {
            setAsked(false);
            onGiveUp();
          }}
          onKeep={() => setAsked(false)}
        />
      )}
    </>
  );
}

/** By its reference where its name was erased. */
const nameOf = ({ headName, reference }: OpenedRecord): Exclude<Words, string> => ({
  text: headName ?? reference,
});

/** What can be done with it. Of a household that the server has nothing can (OQ-29). */
function actionsOf(record: OpenedRecord, props: RecordViewProps, ask: () => void) {
  const { isInFlight, doing, onChange, onGoOn } = props;
  const { isOpen, canChange, said } = record;
  if (isOpen) {
    return (
      <>
        {canChange ? (
          <MainButton
            words="record.go_on"
            onPress={onGoOn}
            disabled={doing !== null}
            testID="go-on"
          />
        ) : null}
        <SecondaryButton
          words="record.give_up"
          onPress={ask}
          busy={doing === 'give_up'}
          testID="give-up"
        />
      </>
    );
  }
  // Nobody changes what they cannot look into first.
  if (!canChange || typeof said === 'string') return undefined;
  return (
    <MainButton
      words={isInFlight ? 'glossary.sending_now' : 'glossary.change'}
      icon="edit"
      onPress={onChange}
      busy={isInFlight || doing === 'change'}
      testID="change"
    />
  );
}

interface GiveUpQuestionProps {
  readonly name: Exclude<Words, string>;
  readonly onGiveUp: () => void;
  readonly onKeep: () => void;
}
/** What was changed goes for good, so this says of which family (PA-11). */
export const GiveUpQuestion = ({ name, onGiveUp, onKeep }: GiveUpQuestionProps) => (
  <Dialog
    open
    title={{ key: 'record.give_up_question', values: { name } }}
    body="record.give_up_body"
    actions={
      <>
        <WarningButton words="record.give_up" onPress={onGiveUp} testID="confirm-give-up" />
        <SecondaryButton words="drafts.keep" onPress={onKeep} testID="keep" />
      </>
    }
    onClose={onKeep}
    testID="give-up-question"
  />
);

interface HouseholdProps {
  readonly record: OpenedRecord;
  readonly trouble: RecordTrouble | null;
}

/** What the phone holds of it: every answer, or the summary that is left. Nothing here changes it. */
function Household({ record, trouble }: HouseholdProps) {
  const { stacks } = useAppearance();
  const language = useLanguage();
  const format = useFormat();
  const { word, withLeader, headName, reference, savedAt, place, said } = record;
  const told = tellingOf(record);
  const isSummary = typeof said === 'string';
  return (
    <Questions>
      <>
        <AppText
          words={headName === null ? 'record.name_erased' : { text: headName }}
          // At 200 percent a long name would be broken in two on the smallest phone.
          role={stacks ? 'labelStrong' : 'heading'}
          header
          testID="record-name"
        />
        <StateWord word={word} withLeader={withLeader} />
        {trouble === null ? null : <Banner {...TROUBLE[trouble]} testID={`trouble-${trouble}`} />}
        {told === null ? null : <Banner {...told} testID="record-told" />}
        <AppText
          words={{ key: 'record.reference', values: { reference } }}
          testID="record-reference"
        />
        <AppText
          words={{ key: 'record.saved', values: { when: format.dateTime(new Date(savedAt)) } }}
          tone="textSecondary"
        />
        {isSummary && place !== null ? (
          <AppText words={{ text: placeLine(place, language) }} testID="record-place" />
        ) : null}
      </>
      {isSummary ? (
        <SummaryLine record={record} />
      ) : (
        <AnswerLines {...said} place={place} noPlace="place.not_opened" />
      )}
    </Questions>
  );
}

/** Why no answer is shown. */
function SummaryLine({ record: { said, flags } }: { readonly record: OpenedRecord }) {
  // That its details were erased stands above.
  if (flags.server_status === 'erased') return null;
  return (
    <AppText
      words={said === 'not_yet' ? 'record.not_yet' : 'record.stored_safely'}
      testID="record-summary"
    />
  );
}

/** What the server has said of it since. S38 and S39 write the final words. */
const STATUS: Readonly<Record<string, TextKey>> = {
  released: 'record.status.released',
  duplicate: 'record.status.duplicate',
  withdrawn: 'record.status.withdrawn',
  corrected: 'record.status.corrected',
  erased: 'record.status.erased',
};

/** What there is to know of it, and to do: the reason first, for whoever has to do something. */
function tellingOf({ isOpen, canChange, flags }: OpenedRecord): BannerProps | null {
  if (isOpen && canChange) return { kind: 'waiting', words: 'syncDetails.being_changed' };
  if (isOpen) {
    return {
      ...{ kind: 'error', words: 'record.change_too_late' },
      detail: 'record.change_too_late_do',
    };
  }
  if (flags.stuck) return { kind: 'error', words: 'record.stuck', detail: 'record.stuck_do' };
  if (flags.change_not_sent) {
    return {
      ...{ kind: 'error', words: 'record.change_not_sent' },
      detail: 'record.change_not_sent_do',
    };
  }
  const { server_status: status } = flags;
  if (status === 'returned') {
    return { kind: 'error', words: 'record.status.returned', detail: 'record.returned_do' };
  }
  const words = status !== null && Object.hasOwn(STATUS, status) ? STATUS[status] : undefined;
  return words === undefined ? null : { kind: 'information', words };
}

/** What did not work, and that nothing was changed by it. */
const TROUBLE: Readonly<Record<RecordTrouble, BannerProps>> = {
  sent: { kind: 'information', words: 'record.sent_meanwhile' },
  full: { kind: 'error', words: 'space.full', detail: 'space.full_nothing_changed' },
  failed: { kind: 'error', words: 'record.not_opened', detail: 'drafts.not_discarded_safe' },
  not_given_up: {
    ...{ kind: 'error', words: 'record.not_given_up' },
    detail: 'drafts.not_discarded_safe',
  },
};
