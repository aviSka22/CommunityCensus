import type { Place, YesOrNo } from '@/services/record-store/types';

import type { Desk } from './desk';
import type { Collection } from './types';

export const keepPlace = (desk: Desk, place: Place | null): void =>
  desk.keep((records, draftId) => records.putPlace(draftId, place));

/** Where the family is met, and where it lives. */
export const createWhere = (desk: Desk): Pick<Collection, 'meetAt' | 'choosePlace'> => ({
  meetAt(atHome: YesOrNo) {
    if (!desk.isOpen()) return;
    desk.set({ atHome, problems: [] });
    desk.keep((records, draftId) => records.putProgress(draftId, { atHome }));
  },
  choosePlace(place) {
    if (!desk.isOpen()) return;
    const isNoneStill = place === null && desk.state().place === null;
    desk.set({ place, problems: [] });
    // Also none: the old place must not stand here again when the form is opened again.
    if (!isNoneStill) keepPlace(desk, place);
  },
});
