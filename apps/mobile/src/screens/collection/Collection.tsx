import { usePreventRemove, useRouter } from 'expo-router';
import { useEffect, type ComponentType } from 'react';

import { collection, useCollection, type Page } from '@/services/collection';
import { useOffline } from '@/services/network-state';

import { ConsentView } from './Consent';
import { HouseholdView } from './Household';
import { useAddHousehold } from './LowSpace';
import { MeetingView } from './Meeting';
import { PlaceView } from './Place';
import { ReviewView } from './Review';
import { SavedView } from './Saved';
import type { StepProps } from './StepPage';

const VIEW: Readonly<Record<Page, ComponentType<StepProps>>> = {
  meeting: MeetingView,
  consent: ConsentView,
  place: PlaceView,
  household: HouseholdView,
  review: ReviewView,
};

/** The form is one route. Which page of it stands is the flow's to say, also after a restart. */
export function CollectionScreen() {
  const router = useRouter();
  const form = useCollection();
  const offline = useOffline();
  const { add, sheet } = useAddHousehold();
  const { stage, page, reference } = form;
  const isOver = stage === 'closed' || stage === 'saved';

  // The phone's own back button and gesture do what Back does.
  usePreventRemove(!isOver, collection.back);
  useEffect(() => {
    if (stage === 'closed') router.dismissTo('/');
  }, [stage, router]);
  useEffect(() => {
    if (stage !== 'form' && stage !== 'saved') return;
    const frame = requestAnimationFrame(() => collection.timing.drawn());
    return () => cancelAnimationFrame(frame);
  }, [stage, page]);

  if (stage === 'closed') return null;
  if (stage === 'saved') {
    return (
      <>
        <SavedView
          reference={reference ?? ''}
          offline={offline}
          onNext={add}
          onDone={() => void collection.close()}
        />
        {sheet}
      </>
    );
  }
  const View = VIEW[page];
  return <View form={form} flow={collection} offline={offline} />;
}
