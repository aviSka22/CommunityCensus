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

/** The page that stands there has fallen silent, and says everything again since its address. */
export function sayAgain(spoken) {
  const lines = now(spoken).split('\n').slice(0, -1);
  const opened = lines.findLastIndex((line) => line.startsWith('opened '));
  if (opened === -1) return;
  const said = lines.slice(opened).filter((line) => !line.startsWith('again '));
  appendFileSync(spoken, said.map((line) => `again ${line.replace(/^~/, '')}\n`).join(''));
}

/**
 * Another page opens. Just before, the one that stood there says everything again, and that is no
 * answer to the new address.
 */
export function openPage(spoken, query) {
  sayAgain(spoken);
  appendFileSync(spoken, `opened ${new URLSearchParams(query).get('n')}\n`);
}
