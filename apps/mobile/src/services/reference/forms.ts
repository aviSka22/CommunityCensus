import type { Client } from '@/network/client';
import { ServerError } from '@/network/errors';
import type { FormsPage, HeldDefinitions } from '@/services/form-engine/definitions/store';

/**
 * `failed`: there was no answer, or what came could not be kept. The form that is held is used as
 * before, and the next question starts where this one stopped.
 */
export type Fetched = 'applied' | 'nothing_new' | 'failed';

export interface FormsFetchParts {
  readonly server: Pick<Client, 'send'>;
  /** What is open on this phone. The app's local store is one. */
  readonly open: {
    readonly records: () => { readonly memberId: string } | null;
    readonly forms: () => HeldDefinitions;
  };
}

/**
 * Asks for the versions of the form that changed since the phone last asked, page by page, and
 * keeps each page as it comes. It never fails: collection does not wait for it.
 */
export function createFormsFetch({ server, open }: FormsFetchParts): () => Promise<Fetched> {
  return async () => {
    const memberId = open.records()?.memberId;
    const forms = open.forms();
    if (memberId === undefined || !forms.canKeep) return 'failed';

    let since = forms.marker();
    let hasBegunAgain = false;
    /** One page, or null where the phone has to begin again from 0. */
    async function ask(as: { readonly member: string }): Promise<FormsPage | null> {
      try {
        const page = await server.send('get', '/v1/reference/forms', { as, query: { since } });
        // Until now the server left out what was only tried out, and the marker has passed it.
        return since > 0 && page.test_group && !forms.inTestGroup() ? null : page;
      } catch (error) {
        const isUnknown = error instanceof ServerError && error.code === 'bad_marker';
        if (!isUnknown || hasBegunAgain) throw error;
        // The server's backup was put back, and its numbers begin before the phone's.
        hasBegunAgain = true;
        return null;
      }
    }

    try {
      let isNew = false;
      for (;;) {
        const page = await ask({ member: memberId });
        if (page === null) {
          since = 0;
          continue;
        }
        await forms.apply(page, since);
        isNew ||= page.versions.length + page.location_rules.length > 0;
        if (!page.has_more) return isNew ? 'applied' : 'nothing_new';
        // It says that there is more, and would give the same again.
        if (page.marker <= since) return 'failed';
        since = page.marker;
      }
    } catch {
      return 'failed';
    }
  };
}
