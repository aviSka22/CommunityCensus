import type { ReactNode } from 'react';
import { View, StyleSheet } from 'react-native';

import { AppText } from '@/design-system/base/AppText';
import { Banner } from '@/design-system/components/feedback/Banner';
import { RecordSummary } from '@/design-system/components/records/RecordSummary';
import { space } from '@/design-system/tokens';
import { useFormat, useLanguage, type TextKey, type Words } from '@/i18n';
import type { OwnEntriesState, OwnEntry } from '@/services/own-entries';

import { ListedRow } from './ListedRow';

export interface ElsewhereProps extends OwnEntriesState {
  readonly offline: boolean;
  readonly onAskAgain: () => void;
}
interface Row {
  readonly key: string;
  readonly row: ReactNode;
}

/**
 * The households of the member that only the server has, under a heading of their own: what is on
 * another phone, or was here before the app was installed again. For most members there is none,
 * and then nothing is said. Each row stands in the list by itself, however many there are.
 */
export function elsewhereRows(props: ElsewhereProps): readonly Row[] {
  const { elsewhere, entries, at, isAsking, hasFailed, offline, onAskAgain } = props;
  const rows = entries.map((entry, index) => ({
    key: entry.id,
    row: (
      <ListedRow>
        <ElsewhereCard entry={entry} number={index + 1} />
      </ListedRow>
    ),
  }));
  const heading: Row[] =
    entries.length === 0 || elsewhere === null || at === null
      ? []
      : [{ key: 'elsewhere', row: <Heading count={elsewhere} at={at} /> }];
  const line = (words: TextKey): Row => ({
    key: 'elsewhere-state',
    row: (
      <ListedRow>
        <AppText words={words} tone="textSecondary" live="polite" testID="elsewhere-state" />
      </ListedRow>
    ),
  });
  // What was fetched before still stands without a network, with its time.
  if (offline)
    return entries.length > 0 ? [...heading, ...rows] : [line('entries.elsewhere_network')];
  if (hasFailed) {
    const again: Row = {
      key: 'elsewhere-state',
      row: (
        <ListedRow>
          <Banner
            kind="waiting"
            words="entries.elsewhere_failed"
            action={{ words: 'common.try_again', onPress: onAskAgain }}
            testID="elsewhere-state"
          />
        </ListedRow>
      ),
    };
    return [...heading, ...rows, again];
  }
  // That it is asked whether there is any at all is told to nobody: mostly there is none.
  const isComing = isAsking && elsewhere !== null && elsewhere > entries.length;
  return [...heading, ...rows, ...(isComing ? [line('entries.elsewhere_asking')] : [])];
}

function Heading({ count, at }: { readonly count: number; readonly at: string }) {
  const format = useFormat();
  return (
    <View style={styles.heading}>
      <AppText
        words={{ key: 'entries.elsewhere', count }}
        role="heading"
        header
        testID="elsewhere"
      />
      <AppText
        words={{ key: 'figure.updated', values: { when: format.dateTime(new Date(at)) } }}
        tone="textSecondary"
        testID="elsewhere-at"
      />
    </View>
  );
}

const SAID: Readonly<Partial<Record<OwnEntry['status'], TextKey>>> = {
  held: 'glossary.with_your_leader',
  duplicate: 'record.status.duplicate',
  withdrawn: 'record.status.withdrawn',
  erased: 'record.status.erased',
};

/** The server says no more of it than this, so there is no page to open. */
function ElsewhereCard({ entry, number }: { readonly entry: OwnEntry; readonly number: number }) {
  const language = useLanguage();
  const format = useFormat();
  const { reference, village, collectedOn, status } = entry;
  const lines: Words[] = village === null ? [] : [{ text: village[language] }];
  if (collectedOn !== null) {
    lines.push({ key: 'entries.added_on', values: { date: format.calendarDate(collectedOn) } });
  }
  return (
    <RecordSummary
      title={reference === null ? 'entries.no_reference' : { text: reference }}
      lines={lines}
      status="sent"
      statusDetail={SAID[status]}
      testID={`elsewhere-${number}`}
    />
  );
}

const styles = StyleSheet.create({ heading: { gap: space.xs, paddingVertical: space.md } });
