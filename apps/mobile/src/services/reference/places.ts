import type { Client } from '@/network/client';
import type { HeldPlaces } from '@/services/places/store';
import type { PlacesPage } from '@/services/places/update';

import type { Fetched } from './forms';

export interface PlacesFetchParts {
  readonly server: Pick<Client, 'send'>;
  /** What is open on this phone. The app's local store is one. */
  readonly open: { readonly records: () => { readonly memberId: string } | null };
  readonly places: Pick<HeldPlaces, 'beginUpdate'>;
}

/**
 * Asks for the places that changed after the version that is held, page by page. They come into use
 * together with the last page, so a question that is cut off is asked again from its beginning.
 * A server that has another list, or an earlier version of this one, changes nothing on the phone.
 * It never fails: collection does not wait for it.
 */
export function createPlacesFetch(parts: PlacesFetchParts): () => Promise<Fetched> {
  const { server, open, places } = parts;
  return async () => {
    const member = open.records()?.memberId;
    if (member === undefined) return 'failed';
    try {
      // This opens the list, so it is ready before the first household, with a network or without.
      const update = await places.beginUpdate();
      const { listId, version } = update;
      let after: string | null = null;
      for (;;) {
        const page: PlacesPage = await server.send('get', '/v1/reference/places', {
          as: { member },
          query: { list_id: listId, since: version, after },
        });
        await update.apply(page);
        if (!page.has_more) return page.version === version ? 'nothing_new' : 'applied';
        // It says that there is more, and would give the same again.
        if (page.next_after === null || page.next_after === after) return 'failed';
        after = page.next_after;
      }
    } catch {
      return 'failed';
    }
  };
}
