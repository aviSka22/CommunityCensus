import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/design-system/base/AppText';
import { MainButton } from '@/design-system/components/actions/buttons';
import { InSight } from '@/design-system/components/structure/InSight';
import { ScreenStates } from '@/design-system/states/ScreenStates';
import { space } from '@/design-system/tokens';

import { PlaceChoice } from './Place';
import { aroundStep, type PageProps } from './StepPage';

/** The family does not agree. One more is counted in its village, and nothing else stays (PA-12). */
export function DeclinedView(props: PageProps<'decline'>) {
  const { form, flow } = props;
  /** For the count alone. It stands on this page, and the draft is told nothing of it. */
  const [place, setPlace] = useState(form.place);
  /** A new object for each Confirm without a village. */
  const [missing, setMissing] = useState<object | null>(null);
  const around = aroundStep(props);

  function confirm() {
    if (place === null) setMissing({});
    else void flow.decline(place.village_id);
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
        {place === null ? <AppText words="declined.choose" /> : null}
      </View>
      <InSight look={missing}>
        <PlaceChoice
          place={place}
          isMissing={missing !== null}
          onPlace={(chosen) => {
            setPlace(chosen);
            setMissing(null);
          }}
        />
      </InSight>
    </ScreenStates>
  );
}

const styles = StyleSheet.create({ words: { gap: space.sm, paddingBottom: space.lg } });
