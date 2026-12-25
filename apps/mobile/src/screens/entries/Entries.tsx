import { useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect } from 'react';

import { AppText } from '@/design-system/base/AppText';
import { MainButton } from '@/design-system/components/actions/buttons';
import { EmptyState } from '@/design-system/components/feedback/EmptyState';
import type { Status } from '@/design-system/components/feedback/StatusPill';
import { LOWEST_SUMMARY, RecordSummary } from '@/design-system/components/records/RecordSummary';
import { StateChips } from '@/design-system/components/records/StateChips';
import { TopBar } from '@/design-system/components/structure/TopBar';
import { ScreenStates } from '@/design-system/states/ScreenStates';
import { useFormat, useLanguage, type Words } from '@/i18n';
import { AppTabs } from '@/navigation/tabs';
import { useAddHousehold, type TooOld } from '@/screens/collection/LowSpace';
import { useFlow } from '@/services/collection';
import { CHIPS, type Chip, type Read } from '@/services/entries';
import { useEntryList, type EntryLine, type EntryList } from '@/services/entries/my-entries';
import { pageTiming } from '@/services/entries/page-timing';
import { useOffline } from '@/services/network-state';
import { ownEntries, useOwnEntries, type OwnEntriesState } from '@/services/own-entries';
import { useSyncStatus } from '@/services/sending';

import { elsewhereRows } from './Elsewhere';
import { ListedRow } from './ListedRow';
import { LOOK, moreOf } from './StateWord';

/** Every household of the member, the newest first. */
export function EntriesScreen() {
  const router = useRouter();
  const flow = useFlow();
  const offline = useOffline();
  const isInFront = useIsFocused();
  // It stands in the address, for Home leads to those that need attention.
  const { chip: asked } = useLocalSearchParams<{ chip?: string }>();
  const chip = CHIPS.find((one) => one === asked) ?? null;
  const { readAgain, more, ...list } = useEntryList(chip, isInFront);
  const read = list.state === 'ready' ? list.read : null;
  // The server is asked for a list only where its rows can be seen: mostly nobody goes so far.
  const isAtEnd = read !== null && isBehind(read, chip);
  const elsewhere = useOwnEntries(isInFront && isAtEnd, offline);
  useEffect(() => {
    if (read === null) return;
    const frame = requestAnimationFrame(() => pageTiming.drawn());
    return () => cancelAnimationFrame(frame);
  }, [read]);
  /** The form lies over this page, and leads back to it. */
  const openForm = () => router.push({ pathname: '/household', params: { over: 'entries' } });
  const { add, sheet, tooOld } = useAddHousehold(() => {
    void flow.start();
    openForm();
  });
  return (
    <>
      <EntriesView
        list={list}
        elsewhere={elsewhere}
        chip={chip}
        inFlight={useSyncStatus().inFlight}
        offline={offline}
        tooOld={tooOld}
        onChip={(chosen) => router.setParams({ chip: chosen ?? '' })}
        onOpen={({ id, kind, isChange }) => {
          // What is saved is opened on its page, which asks for an unlock (PA-36). So is a change
          // of it: there it can be gone on with, or given up.
          if (kind === 'saved' || isChange) {
            pageTiming.begin('record');
            return router.push(`/record/${id}`);
          }
          void flow.resume(id);
          openForm();
        }}
        onMore={() => {
          more();
          if (isAtEnd) void ownEntries.more();
        }}
        onAskAgain={() => void ownEntries.list({ isAskedFor: true })}
        onReadAgain={readAgain}
        onAdd={add}
      />
      {sheet}
    </>
  );
}

export interface EntriesViewProps {
  readonly list: Read<EntryList>;
  /** What only the server has of the member's households. */
  readonly elsewhere: OwnEntriesState;
  /** What the list is narrowed to. */
  readonly chip: Chip | null;
  /** Those that are in a request now. */
  readonly inFlight: readonly string[];
  readonly offline: boolean;
  readonly tooOld: TooOld;
  readonly onChip: (chip: Chip | null) => void;
  readonly onOpen: (line: EntryLine) => void;
  /** The member comes near the end. */
  readonly onMore: () => void;
  /** The server could not be asked. */
  readonly onAskAgain: () => void;
  readonly onReadAgain: () => void;
  readonly onAdd: () => void;
}

const CHIP_OF = Object.fromEntries(CHIPS.map((chip) => [LOOK[chip], chip])) as Readonly<
  Record<Status, Chip>
>;
const NOTHING: EntryList = {
  counts: { draft: 0, on_this_phone: 0, sent: 0, needs_attention: 0 },
  lines: [],
  hasMore: false,
};

/** All that the server has of them is sent. They stand behind the last one of this phone. */
const isBehind = ({ hasMore }: EntryList, chip: Chip | null): boolean =>
  !hasMore && (chip === null || chip === 'sent');

export function EntriesView(props: EntriesViewProps) {
  const { list, elsewhere, chip, inFlight, offline, tooOld } = props;
  const { onChip, onOpen, onMore, onAskAgain, onReadAgain, onAdd } = props;
  const read = list.state === 'ready' ? list.read : NOTHING;
  const { counts, lines } = read;
  const isNone = CHIPS.every((one) => counts[one] === 0);
  const beyond = isBehind(read, chip) ? elsewhereRows({ ...elsewhere, offline, onAskAgain }) : [];
  return (
    <ScreenStates
      state={list.state === 'ready' && isNone && beyond.length === 0 ? 'empty' : list.state}
      empty={{ words: 'tabs.entries_empty' }}
      error={{ what: 'home.unread', keptSafe: 'home.unread_safe', onRetry: onReadAgain }}
      offline={offline}
      tooOld={tooOld}
      top={<TopBar title="glossary.tab_entries" />}
      action={
        <MainButton
          words="home.add"
          icon="add"
          onPress={onAdd}
          disabled={tooOld !== undefined}
          testID="add-household"
        />
      }
      tabs={<AppTabs selected="entries" />}
      rows={{
        keys: [...lines.map(({ id }) => id), ...beyond.map(({ key }) => key)],
        lowest: LOWEST_SUMMARY,
        draw: (at) => {
          const line = lines[at];
          if (line === undefined) return beyond[at - lines.length]?.row ?? null;
          return (
            <ListedRow>
              <EntryCard
                line={line}
                isInFlight={inFlight.includes(line.id)}
                number={at + 1}
                onOpen={() => onOpen(line)}
              />
            </ListedRow>
          );
        },
        onNearEnd: onMore,
      }}
      testID="entries"
    >
      {isNone ? (
        <EmptyState words="tabs.entries_empty" />
      ) : (
        <StateChips
          counts={{
            draft: counts.draft,
            onThisPhone: counts.on_this_phone,
            sent: counts.sent,
            needsAttention: counts.needs_attention,
          }}
          chosen={chip === null ? null : LOOK[chip]}
          onChoose={(status) => onChip(status === null ? null : CHIP_OF[status])}
          testID="chips"
        />
      )}
      {!isNone && lines.length === 0 && beyond.length === 0 ? (
        <AppText words="entries.none_here" testID="none-here" />
      ) : null}
    </ScreenStates>
  );
}

interface EntryCardProps {
  readonly line: EntryLine;
  readonly isInFlight: boolean;
  /** From 1. */
  readonly number: number;
  readonly onOpen: () => void;
}

/** One household of this phone. The whole of it opens it. */
function EntryCard({ line, isInFlight, number, onOpen }: EntryCardProps) {
  const language = useLanguage();
  const format = useFormat();
  const { kind, headName, village, reference, at, isOld, isChange } = line;
  // On the storage a household in a request is as it was: only the engine knows of it.
  const isLeaving = isInFlight && line.word === 'on_this_phone';
  const said = isLeaving ? { ...line, word: 'sending_now' as const } : line;
  const place: Words[] = village === null ? [] : [{ text: village[language] }];
  const mark = isOld ? ({ icon: 'waiting', words: 'drafts.old', tone: 'waiting' } as const) : null;
  return (
    <RecordSummary
      title={
        headName === null
          ? kind === 'draft'
            ? 'drafts.no_name'
            : 'record.name_erased'
          : { text: headName }
      }
      lines={
        kind === 'draft'
          ? [...place, { key: 'drafts.changed', values: { when: format.dateTime(new Date(at)) } }]
          : [...place, { text: reference ?? '' }]
      }
      status={LOOK[said.word]}
      statusDetail={isChange ? 'syncDetails.being_changed' : moreOf(said)}
      mark={mark ?? undefined}
      onPress={onOpen}
      testID={`entry-${number}`}
    />
  );
}
