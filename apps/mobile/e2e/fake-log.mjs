/** The log of a phone that is played: `logcat` gives what stands in the file, and what comes. */
import { existsSync, readFileSync } from 'node:fs';

export function playLog(spoken) {
  let read = 0;
  setInterval(() => {
    if (!existsSync(spoken)) return;
    const all = readFileSync(spoken, 'utf8');
    process.stdout.write(all.slice(read));
    read = all.length;
  }, 5);
}
