import { Directory, File, Paths } from 'expo-file-system';

/**
 * Whether this installation has run before. An iPhone keeps the key store when an app is removed,
 * so only a file in the app's own storage can tell (security section 5). S06 takes this over with
 * the rest of the database folder.
 */
export interface FirstRun {
  isMarked(): boolean;
  mark(): void;
}

const folder = () => new Directory(Paths.document, 'census-db');
const marker = () => new File(folder(), 'first-run');

export const firstRun: FirstRun = {
  isMarked: () => marker().exists,
  mark() {
    folder().create({ intermediates: true, idempotent: true });
    marker().create({ overwrite: true });
  },
};
