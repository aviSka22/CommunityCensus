import type { Client } from '@/network/client';
import { server } from '@/services/auth';
import { usableVersion } from '@/services/form-engine';
import { localStore } from '@/services/local-store';
import { createReferenceRun, type ReferenceRun } from '@/services/sync/reference-run';

import { createFormsFetch } from './forms';

/** A question ends with the run that it is a part of. */
const during = (signal: AbortSignal): Pick<Client, 'send'> => ({
  send: (method, route, request) => server.send(method, route, { ...request, signal }),
});

/**
 * The form and the lists of who is signed in, and what asks for the rest of them. The check-in is
 * the only one that does (S17). S14 adds its list of places.
 */
export const reference: ReferenceRun = createReferenceRun({
  forms: () => localStore.forms(),
  formInUse: () => usableVersion(localStore.forms(), new Date()).versionNo,
  places: () => Promise.resolve(null),
  fetchForms: (signal) => createFormsFetch({ server: during(signal), open: localStore })(),
  fetchPlaces: () => Promise.resolve(),
});
