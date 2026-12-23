/** The log of a phone that is played. It stands in the file `spoken`. */
import { appendFileSync, existsSync, readFileSync } from 'node:fs';

const now = (spoken) => (existsSync(spoken) ? readFileSync(spoken, 'utf8') : '');

/**
 * `logcat` gives what stands there, and what comes; with `-d` it gives what stands there. A line
 * that begins with `~` is lost on its way to who follows.
 */
export function playLog(spoken) {
  if (process.argv.includes('-d')) {
    process.stdout.write(now(spoken).replace(/^~/gm, ''));
    return;
  }
  let read = 0;
  setInterval(() => {
    const all = now(spoken);
    process.stdout.write(all.slice(read).replace(/^~.*\n/gm, ''));
    read = all.length;
  }, 5);
}

/**
 * Another page opens. Just before, the one that stood there says everything again, as it does after
 * a silence, and that is no answer to the new address.
 */
export function openPage(spoken, query) {
  const lines = now(spoken).split('\n').slice(0, -1);
  const before = lines.findLastIndex((line) => line.startsWith('opened '));
  const again = before === -1 ? [] : lines.slice(before).map((line) => `again ${line}`);
  const opened = `opened ${new URLSearchParams(query).get('n')}`;
  appendFileSync(spoken, [...again, opened].map((line) => `${line}\n`).join(''));
}
