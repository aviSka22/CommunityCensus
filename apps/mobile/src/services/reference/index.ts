import type { Client } from '@/network/client';
import { server } from '@/services/auth';
import { usableVersion } from '@/services/form-engine';
import { localStore } from '@/services/local-store';
import { places } from '@/services/places/app-places';
import { createReferenceRun, type ReferenceRun } from '@/services/sync/reference-run';

import { createFormsFetch } from './forms';
import { createPlacesFetch } from './places';

/** A question ends with the run that it is a part of. */
const during = (signal: AbortSignal): Pick<Client, 'send'> => ({
  send: (method, route, request) => server.send(method, route, { ...request, signal }),
});

/**
 * The form and the lists of who is signed in, and what asks for the rest of them. The check-in is
 * the only one that does (S17).
 */
export const reference: ReferenceRun = createReferenceRun({
  forms: () => localStore.forms(),
  formInUse: () => usableVersion(localStore.forms(), new Date()).versionNo,
  places: () => places.about(),
  fetchForms: (signal) => createFormsFetch({ server: during(signal), open: localStore })(),
  fetchPlaces: (signal) =>
    createPlacesFetch({ server: during(signal), open: localStore, places })(),
});
