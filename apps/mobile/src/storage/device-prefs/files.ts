import { File, Paths } from 'expo-file-system';

import type { PreferenceFiles } from './store';

const NAME = 'device-prefs.json';

function read(name: string): string | null {
  try {
    return new File(Paths.document, name).textSync();
  } catch {
    return null;
  }
}

export const preferenceFiles: PreferenceFiles = {
  readCurrent: () => read(NAME),
  readNext: () => read(`${NAME}.next`),
  replace(content) {
    const next = new File(Paths.document, `${NAME}.next`);
    next.writeSync(content);
    next.moveSync(new File(Paths.document, NAME), { overwrite: true });
  },
};
