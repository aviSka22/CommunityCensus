import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/design-system/base/AppText';
import { MainButton, SecondaryButton } from '@/design-system/components/actions/buttons';
import { Card } from '@/design-system/components/structure/Card';
import { ScreenStates } from '@/design-system/states/ScreenStates';
import { space } from '@/design-system/tokens';
import { useLanguage } from '@/i18n';
import { outerLine, placeOf } from '@/services/places/place';
import type { PlaceRow } from '@/services/places/types';

import { PlaceRows } from './place/PlaceRows';
import { reasonFor } from './place/words';
import { aroundStep, type PageProps } from './StepPage';

interface VillageCardProps {
  readonly village: PlaceRow;
  readonly onChange: () => void;
}
function VillageCard({ village, onChange }: VillageCardProps) {
  const language = useLanguage();
  return (
    <Card>
      <AppText words={{ text: village.names[language] }} role="heading" testID="village" />
      <AppText words={{ text: outerLine(village, language) }} />
      <SecondaryButton
        words="glossary.change"
        icon="edit"
        onPress={onChange}
        testID="change-place"
      />
    </Card>
  );
}

/** The family does not agree. One more is counted in its village, and nothing else stays (PA-12). */
export function DeclinedView(props: PageProps<'decline' | 'placeLists'>) {
  const { form, flow } = props;
  /** For the count alone. It stands on this page, and the draft is told nothing of it. */
  const [chosen, setChosen] = useState<PlaceRow | null>(null);
  const [isChanging, setChanging] = useState(false);
  /** A new object for each Confirm without a village. */
  const [missing, setMissing] = useState<object | null>(null);
  const around = aroundStep(props);
  const place = chosen ?? form.place;
  const village = placeOf(place);

  function choose(now: PlaceRow) {
    setChosen(now);
    setChanging(placeOf(now) === null);
    setMissing(null);
  }
  function confirm() {
    if (village === null) setMissing({});
    else void flow.decline(village.village_id);
  }
  return (
    <ScreenStates
      {...around}
      action={
        around.state === 'error' ? undefined : (
          <MainButton words="glossary.confirm" onPress={confirm} testID="confirm" />
        )
      }
      testID="declined"
    >
      <View style={styles.words}>
        <AppText words="declined.title" role="title" header />
        <AppText words="declined.nothing_kept" />
        {village === null ? <AppText words="declined.choose" /> : null}
      </View>
      {place === null || village === null || isChanging ? (
        <PlaceRows
          chosen={place}
          onChoose={choose}
          reason={reasonFor(chosen === null && form.isPlaceGone, missing !== null)}
          look={missing}
          lists={flow.placeLists}
        />
      ) : (
        <VillageCard village={place} onChange={() => setChanging(true)} />
      )}
    </ScreenStates>
  );
}

const styles = StyleSheet.create({ words: { gap: space.sm, paddingBottom: space.lg } });
