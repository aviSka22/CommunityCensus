import { DEFAULTS, readPreferences, type PreferenceKey, type Preferences } from './keys';

/** Two files, so that one of them is always whole. Each reads as null when it is not there. */
export interface PreferenceFiles {
  readCurrent(): string | null;
  readNext(): string | null;
  /** Writes the next file in full, and then puts it in the place of the current one. */
  replace(content: string): void;
}

export interface PreferenceStore {
  /** The same object until something changes. */
  readonly all: () => Preferences;
  set<K extends PreferenceKey>(key: K, value: Preferences[K]): void;
  readonly subscribe: (listener: () => void) => () => void;
}

export function openPreferences(files: PreferenceFiles): PreferenceStore {
  const listeners = new Set<() => void>();
  // An iPhone removes the current file before it moves the next one in. A stop between the two
  // leaves the next one, which is whole.
  let now = readPreferences(files.readCurrent()) ?? readPreferences(files.readNext()) ?? DEFAULTS;

  return {
    all: () => now,
    set(key, value) {
      if (now[key] === value) return;
      now = { ...now, [key]: value };
      try {
        files.replace(JSON.stringify(now));
      } catch {
        // A full phone keeps the choice until the app closes. Nothing else depends on this file.
      }
      listeners.forEach((listener) => listener());
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
