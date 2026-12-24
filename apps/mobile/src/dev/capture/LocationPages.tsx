import { useContext } from 'react';

import { Screen } from '@/design-system/components/structure/Screen';
import { TopBar } from '@/design-system/components/structure/TopBar';
import { ForcedStateContext, type ShownState } from '@/design-system/states/forced-state';
import { OfflineStrip } from '@/design-system/states/OfflineStrip';
import { LocationSheet, type LocationSheetProps } from '@/screens/collection/LocationStatus';
import { WhyLocationView } from '@/screens/entry/WhyLocation';
import type { DraftLocation } from '@/services/record-store/types';

import { nothing } from '../gallery/Example';

import type { CapturedScreenProps } from './screens';

export const WhyLocationPage = () => <WhyLocationView onContinue={nothing} />;

/** No family lives there: it is in the sea. */
export const FOUND: DraftLocation = {
  rule: 'try',
  reading: {
    ...{ lat_ud: 10_000_000, lon_ud: 70_000_000, accuracy_m: 12 },
    at: '2027-03-08T05:46:03Z',
  },
  state: 'found',
};
export const LOOKING: DraftLocation = { rule: 'try', reading: null, state: 'trying' };
/** Nothing that is tapped in a picture does anything. */
export const LOOKING_ACTS = { lookAgain: nothing, secondsLeft: () => 34 };

/** What the sheet shows in each state of the pictures. */
const IN_STATE: Readonly<Record<ShownState, DraftLocation>> = {
  ready: FOUND,
  offline: FOUND,
  too_old: FOUND,
  // It has found itself, and looks for better.
  loading: { ...FOUND, state: 'trying' },
  empty: { rule: 'off', reading: null, state: 'none' },
  error: { ...LOOKING, state: 'none' },
};
const REQUIRED = { rule: 'required', reading: null } as const;
const IN_FIXTURE: Readonly<Record<string, Partial<LocationSheetProps['form']>>> = {
  elsewhere: { atHome: 'no', location: null },
  refused: { location: { ...REQUIRED, state: 'refused' } },
  'why-none': { location: { ...REQUIRED, state: 'none' }, isAskedWhy: true },
  'why-refused': { location: { ...REQUIRED, state: 'refused' }, isAskedWhy: true },
};

/** The sheet over a page that is left empty. In `why-` Save has opened it. */
export function LocationStatusPage({ fixture }: CapturedScreenProps) {
  const state = useContext(ForcedStateContext) ?? 'ready';
  const form = { atHome: 'yes', location: IN_STATE[state], isAskedWhy: false } as const;
  return (
    <Screen
      top={<TopBar title="home.add" onBack={nothing} />}
      strip={state === 'offline' ? <OfflineStrip /> : undefined}
      testID="location"
    >
      <LocationSheet
        form={{ ...form, ...IN_FIXTURE[fixture] }}
        flow={{ ...LOOKING_ACTS, save: () => Promise.resolve(), back: nothing }}
        open
        onClose={nothing}
      />
    </Screen>
  );
}
