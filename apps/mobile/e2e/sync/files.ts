/** The members' files of the app, which root alone can read. */
import type { Run } from './check.ts';

const KEPT = '/data/local/tmp/census-kept';
/** All but what SQLite makes anew at each start. */
const OF_MEMBERS = 'ls | grep ^member- | grep -v shm';

export function filesOf({ phone, appId }: Run) {
  const inside = (command: string) =>
    phone.asRoot(`cd /data/data/${appId}/files/census-db && ${command}`);
  return {
    /** The checksum of each. The app must not run, nor for the two that follow. */
    look: () => inside(`md5sum $(${OF_MEMBERS})`),
    keep: () =>
      void inside(`rm -rf ${KEPT} && mkdir ${KEPT} && cp $(${OF_MEMBERS}) ${KEPT} && echo kept`),
    /** Into the files that are there, so that they stay the app's own. */
    putBack: () =>
      void inside(`for one in $(${OF_MEMBERS}); do cat ${KEPT}/$one >$one || exit 1; done`),
    /** The bytes of all of them, without the log beside each. */
    size: () => Number(inside(`cat $(${OF_MEMBERS} | grep -v wal) | wc -c`)),
  };
}
