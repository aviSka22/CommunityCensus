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
  /** Several at once and in one write, so that no stop leaves a part of them. */
  change(choices: Partial<Preferences>): void;
  /** False after a write that failed. What was chosen then holds until the app closes. */
  readonly isKept: () => boolean;
  /** Writes all of it again. */
  keep(): void;
  readonly subscribe: (listener: () => void) => () => void;
}

export function openPreferences(files: PreferenceFiles): PreferenceStore {
  const listeners = new Set<() => void>();
  // An iPhone removes the current file before it moves the next one in. A stop between the two
  // leaves the next one, which is whole.
  let now = readPreferences(files.readCurrent()) ?? readPreferences(files.readNext()) ?? DEFAULTS;
  let isKept = true;

  function write(): void {
    try {
      files.replace(JSON.stringify(now));
      isKept = true;
    } catch {
      isKept = false;
    }
  }
  const tell = (): void => listeners.forEach((listener) => listener());

  function change(choices: Partial<Preferences>): void {
    const keys = Object.keys(choices) as PreferenceKey[];
    if (keys.every((key) => now[key] === choices[key])) return;
    now = { ...now, ...choices };
    write();
    tell();
  }

  return {
    all: () => now,
    set: (key, value) => change({ [key]: value }),
    change,
    isKept: () => isKept,
    keep() {
      const wasKept = isKept;
      write();
      if (isKept !== wasKept) tell();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
