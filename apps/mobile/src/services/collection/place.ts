import type { Place, YesOrNo } from '@/services/record-store/types';

import type { Desk } from './desk';
import type { Collection } from './types';

export const keepPlace = (desk: Desk, place: Place): void =>
  desk.keep('place', (records, draftId) => records.putPlace(draftId, place));

/** Where the family is met, and where it lives. */
export const createWhere = (desk: Desk): Pick<Collection, 'meetAt' | 'choosePlace'> => ({
  meetAt(atHome: YesOrNo) {
    if (desk.state().stage !== 'form') return;
    desk.set({ atHome, problems: [] });
    desk.keep('atHome', (records, draftId) => records.putProgress(draftId, { atHome }));
  },
  choosePlace(place) {
    if (desk.state().stage !== 'form') return;
    desk.set({ place, problems: [] });
    if (place !== null) keepPlace(desk, place);
  },
});
