import { useEffect, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { AppText } from '@/design-system/base/AppText';
import { SecondaryButton, TextButton } from '@/design-system/components/actions/buttons';
import { ChoiceRows, type Option } from '@/design-system/components/choices/ChoiceRow';
import { Banner } from '@/design-system/components/feedback/Banner';
import { EmptyState } from '@/design-system/components/feedback/EmptyState';
import { BottomSheet } from '@/design-system/components/structure/BottomSheet';
import { ErrorState } from '@/design-system/states/ErrorState';
import { SuccessState } from '@/design-system/states/SuccessState';
import { space } from '@/design-system/tokens';
import { useSpoken, type Words } from '@/i18n';
import { isBehind, type Collection, type CollectionState } from '@/services/collection';
import type { DraftLocation, WhyNone } from '@/services/record-store/types';

const WORD: Readonly<Record<DraftLocation['state'], Words>> = {
  trying: 'location.looking',
  found: 'location.found',
  none: 'location.not_found',
  refused: 'location.not_allowed',
};
const RULE = { try: 'location.rule_try', required: 'location.rule_required' } as const;

const REASONS: readonly Option<WhyNone>[] = [
  { id: 'no_signal_indoors', words: 'location.no_signal' },
  { id: 'permission_refused', words: 'location.not_allowed' },
  { id: 'entered_later', words: 'location.entered_later' },
];

/** Null before the Place page, and there until it is known whether the phone is to look. */
function wordOf({ page, atHome, location }: CollectionState): Words | null {
  if (isBehind('place', page)) return null;
  if (atHome === 'no' || location?.rule === 'off') return 'common.off';
  return location === null ? null : WORD[location.state];
}

/** The line under the title of a step, one word long, and the sheet that it opens. */
export function useLocation(props: Pick<LocationSheetProps, 'flow'> & { form: CollectionState }) {
  const [isOpen, setOpen] = useState(false);
  const spoken = useSpoken();
  const word = wordOf(props.form);
  return {
    line:
      word === null ? null : (
        <View style={styles.line}>
          <TextButton
            words={word}
            name={spoken('location.title', word)}
            icon="place"
            onPress={() => setOpen(true)}
            testID="location-line"
          />
        </View>
      ),
    sheet: <LocationSheet {...props} open={isOpen} onClose={() => setOpen(false)} />,
  };
}

export interface LocationSheetProps {
  readonly form: Pick<CollectionState, 'atHome' | 'location' | 'isAskedWhy'>;
  readonly flow: Pick<Collection, 'lookAgain' | 'secondsLeft' | 'save' | 'back'>;
  readonly open: boolean;
  readonly onClose: () => void;
}

/**
 * How it stands with the location, and never where that is. Save opens it too, where the district
 * wants one and there is none: whichever reason is chosen, the household is saved.
 */
export function LocationSheet({ form, flow, open, onClose }: LocationSheetProps) {
  const { atHome, location, isAskedWhy } = form;

  function content() {
    if (atHome === 'no' || location === null) {
      return <EmptyState icon="place" words="location.elsewhere" />;
    }
    const { rule } = location;
    if (rule === 'off') return <EmptyState icon="place" words="location.off" />;
    return (
      <>
        {isAskedWhy ? (
          <ChoiceRows
            label="location.why_none"
            options={REASONS}
            value={null}
            onChange={(why) => void flow.save([], why)}
          />
        ) : (
          <AppText words={RULE[rule]} tone="textSecondary" />
        )}
        <Looked location={location} isAskedWhy={isAskedWhy} flow={flow} />
      </>
    );
  }
  return (
    <BottomSheet
      open={open || isAskedWhy}
      title="location.title"
      onClose={isAskedWhy ? flow.back : onClose}
      testID="location-status"
    >
      {content()}
    </BottomSheet>
  );
}

interface LookedProps extends Pick<LocationSheetProps, 'flow'> {
  readonly location: DraftLocation;
  readonly isAskedWhy: boolean;
}

/** What the phone has come to, and what the member can do about it. */
function Looked({ location: { state, reading }, isAskedWhy, flow }: LookedProps) {
  const within: Words | null = reading && {
    key: 'location.found_within',
    count: reading.accuracy_m,
  };
  if (state === 'trying') {
    return (
      <View style={styles.looking}>
        <AppText words="location.looking_for" role="heading" align="center" live="polite" />
        <SecondsLeft read={flow.secondsLeft} />
        {within === null ? null : <AppText words={within} align="center" />}
      </View>
    );
  }
  if (state === 'refused') {
    return (
      <>
        <Banner kind="waiting" words="location.not_allowed_here" detail="location.not_read_safe" />
        <SecondaryButton
          words="location.open_settings"
          onPress={() => void Linking.openSettings().catch(() => undefined)}
          testID="open-settings"
        />
      </>
    );
  }
  const again = (
    <SecondaryButton
      words="common.try_again"
      icon="retry"
      onPress={flow.lookAgain}
      testID="look-again"
    />
  );
  if (within !== null) return <SuccessState words={within} action={again} />;
  if (isAskedWhy) return again;
  return (
    <ErrorState
      what="location.not_read"
      keptSafe="location.not_read_safe"
      onRetry={flow.lookAgain}
    />
  );
}

/** It counts by itself, so that nothing else is drawn again with every second. */
function SecondsLeft({ read }: { readonly read: () => number }) {
  const [left, setLeft] = useState(read);
  useEffect(() => {
    const timer = setInterval(() => setLeft(read()), 1000);
    return () => clearInterval(timer);
  }, [read]);
  return (
    <AppText
      words={{ key: 'location.seconds_left', count: left }}
      align="center"
      testID="seconds-left"
    />
  );
}

const styles = StyleSheet.create({
  // The icon stands in line with the title above it.
  line: { flexDirection: 'row', marginLeft: -space.sm },
  looking: { alignItems: 'center', gap: space.sm, paddingVertical: space.lg },
});
