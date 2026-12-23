import { placeOf } from '@/services/places/place';
import { createPlaceLists } from '@/services/places/recent';
import type { Draft, Place, YesOrNo } from '@/services/record-store/types';

import type { Desk } from './desk';
import type { Collection, CollectionState } from './types';

/** The village or ward that stands, as a household carries it. */
const chosenOn = (desk: Desk): Place | null => placeOf(desk.state().place);

/** Also none: while another one is half chosen, the old place must not come back with the draft. */
export function keepPlace(desk: Desk): void {
  const place = chosenOn(desk);
  desk.keep((records, draftId) => records.putPlace(draftId, place));
}
/** For the top of the list in its taluk, once the household is saved. */
export function notePlace(desk: Desk): void {
  const place = chosenOn(desk);
  if (place !== null) void desk.parts.recentPlaces().note(place);
}

type Standing = Pick<CollectionState, 'place' | 'isPlaceUnread' | 'isPlaceGone'>;

const NOWHERE: Standing = { place: null, isPlaceUnread: false, isPlaceGone: false };

/** Where the family is met, and where it lives. */
export interface Where extends Pick<Collection, 'meetAt' | 'choosePlace' | 'placeLists'> {
  /**
   * What the form begins with: the place of the draft, or that of the last household where it has
   * none, and of either only what is still offered. The change of a saved household keeps the
   * place that this one names, for as long as the list knows it.
   */
  begin(left: Draft | undefined, last: Place | null): Promise<Standing>;
  /** Where the list of places could not be opened. */
  readAgain(): Promise<void>;
}

export function createWhere(desk: Desk): Where {
  const { set, state } = desk;
  const { places, recentPlaces } = desk.parts;
  let read = (): Promise<Standing> => Promise.resolve(NOWHERE);

  /** A list that does not open keeps nobody from the pages before this one. */
  async function stand(own: Place | null, last: Place | null, isSaved: boolean): Promise<Standing> {
    const from = own ?? last;
    if (from === null) return NOWHERE;
    try {
      const named = isSaved ? await places.get(from.village_id) : null;
      const place = named ?? (await places.stillOffered(from));
      return { ...NOWHERE, place, isPlaceGone: own !== null && placeOf(place) === null };
    } catch {
      return { ...NOWHERE, isPlaceUnread: true };
    }
  }

  return {
    placeLists: createPlaceLists(places, recentPlaces),
    meetAt(atHome: YesOrNo) {
      if (!desk.isOpen()) return;
      set({ atHome, problems: [] });
      desk.keep((records, draftId) => records.putProgress(draftId, { atHome }));
    },
    choosePlace(place) {
      if (!desk.isOpen()) return;
      const { isPlaceUnread, isPlaceGone } = state();
      const hadNone = chosenOn(desk) === null && !isPlaceUnread && !isPlaceGone;
      set({ ...NOWHERE, place, problems: [] });
      // On the way to the first village there is nothing to keep, nor to tell of a full phone.
      if (!hadNone || chosenOn(desk) !== null) keepPlace(desk);
    },
    begin(left, last) {
      read = () => stand(left?.place ?? null, last, left !== undefined && left.baseRev > 0);
      return read();
    },
    async readAgain() {
      const { form } = desk;
      if (!state().isPlaceUnread) return;
      const now = await read();
      if (desk.form !== form || !state().isPlaceUnread || now.isPlaceUnread) return;
      // Next or Save may have asked for the place meanwhile, and here it is.
      set({ ...now, problems: [] });
    },
  };
}
