import type { Place, YesOrNo } from '@/services/record-store/types';

import type { Desk } from './desk';

/** Where the family is met, and where it lives. */
export interface Where {
  meetAt(atHome: YesOrNo): void;
  /** Null while a new place is only half chosen: the old one must not stand in for it. */
  choosePlace(place: Place | null): void;
}

export const keepPlace = (desk: Desk, place: Place): void =>
  desk.keep('place', (records, draftId) => records.putPlace(draftId, place));

export const createWhere = (desk: Desk): Where => ({
  meetAt(atHome) {
    desk.set({ atHome, problems: {} });
    desk.keep('atHome', (records, draftId) => records.putProgress(draftId, { atHome }));
  },
  choosePlace(place) {
    desk.set({ place, problems: {} });
    if (place !== null) keepPlace(desk, place);
  },
});
