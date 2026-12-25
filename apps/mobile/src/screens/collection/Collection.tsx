import { useLocalSearchParams, usePreventRemove, useRouter } from 'expo-router';
import { useEffect, type ComponentType } from 'react';

import { WhyLocationView } from '@/screens/entry/WhyLocation';
import { useCollection, useFlow, type CollectionState, type Page } from '@/services/collection';
import { useOffline } from '@/services/network-state';

import { ConsentView } from './Consent';
import { DeclinedView } from './Declined';
import { DraftsView } from './Drafts';
import { AddedView, HouseholdView } from './Household';
import { useAddHousehold } from './LowSpace';
import { MeetingView } from './Meeting';
import { MembersView } from './Members';
import { PlaceView } from './Place';
import { PossibleDuplicateView } from './PossibleDuplicate';
import { RespondentView } from './Respondent';
import { ReviewView } from './Review';
import { SavedView } from './Saved';
import type { StepProps } from './StepPage';

/** What stands in place of a page of the form. */
const BESIDE = { declining: DeclinedView, duplicate: PossibleDuplicateView } as const;
const VIEW: Readonly<Record<Page, ComponentType<StepProps>>> = {
  meeting: MeetingView,
  consent: ConsentView,
  place: PlaceView,
  household: HouseholdView,
  added: AddedView,
  members: MembersView,
  respondent: RespondentView,
  review: ReviewView,
};

/** Where a tap that is measured has led to. */
const DRAWN: readonly CollectionState['stage'][] = ['choose', 'form', 'saved'];

/** The form at its address: `over` says that it was begun from the page below it. */
export function CollectionRoute() {
  const { over } = useLocalSearchParams<{ over?: string }>();
  return <CollectionScreen leadsBack={over !== undefined} />;
}

export interface CollectionScreenProps {
  /** To the page below: My entries, or the page of a household. Else it ends at Home. */
  readonly leadsBack?: boolean;
}

/** The form is one route. Which page of it stands is the flow's to say, also after a restart. */
export function CollectionScreen({ leadsBack = false }: CollectionScreenProps) {
  const router = useRouter();
  const flow = useFlow();
  const form = useCollection();
  const offline = useOffline();
  const { add, sheet, tooOld } = useAddHousehold(() => void flow.startNew());
  const { stage, page, saved } = form;
  const isOver = stage === 'closed' || stage === 'saved';

  // The phone's own back button and gesture do what Back does.
  usePreventRemove(!isOver, flow.back);
  useEffect(() => {
    if (stage !== 'closed') return;
    if (leadsBack && router.canGoBack()) router.back();
    else router.dismissTo('/');
  }, [stage, leadsBack, router]);
  useEffect(() => {
    if (!DRAWN.includes(stage)) return;
    const frame = requestAnimationFrame(() => flow.timing.drawn());
    return () => cancelAnimationFrame(frame);
  }, [stage, page, flow]);

  if (stage === 'closed') return null;
  if (stage === 'explaining') {
    return <WhyLocationView onContinue={() => void flow.askLocation()} />;
  }
  if (saved !== null) {
    return (
      <>
        <SavedView
          saved={saved}
          offline={offline}
          tooOld={tooOld}
          onNext={add}
          onDone={() => void flow.close()}
        />
        {sheet}
      </>
    );
  }
  if (stage === 'choose') {
    return <DraftsView form={form} flow={flow} offline={offline} tooOld={tooOld} />;
  }
  const View = stage in BESIDE ? BESIDE[stage as keyof typeof BESIDE] : VIEW[page];
  return <View form={form} flow={flow} offline={offline} />;
}
