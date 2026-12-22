import type { FileSystem } from './ports';

/**
 * Whether this installation has run before. An iPhone keeps the key store when an app is removed,
 * so only a file in the app's own storage can tell (security section 5).
 */
export interface FirstRun {
  isMarked(): boolean;
  mark(): void;
}

const MARKER = 'first-run';

export function createFirstRun(files: FileSystem): FirstRun {
  const isMarked = () => files.names().includes(MARKER);
  return {
    isMarked,
    mark() {
      if (!isMarked()) files.create(MARKER);
    },
  };
}
