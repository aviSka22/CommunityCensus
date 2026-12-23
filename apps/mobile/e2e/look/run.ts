/**
 * A session that builds in the cloud can read the log of a job, but its network may refuse the
 * files of one. So the pictures that it has to look at (S04, PA-52) also stand in the log.
 *
 *   node e2e/look/run.ts write <folder with the pictures>            prints them
 *   node e2e/look/run.ts read <log of the job> <folder to put them>
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { linesOf, picturesIn } from './pictures.ts';

function main(): number {
  const [what, from = '', to = ''] = process.argv.slice(2);
  if (what === 'write' && from !== '') {
    for (const file of readdirSync(from).filter((one) => one.endsWith('.png'))) {
      const lines = linesOf(path.basename(file, '.png'), readFileSync(path.join(from, file)));
      console.log(lines.join('\n'));
    }
    return 0;
  }
  if (what === 'read' && from !== '' && to !== '') {
    const pictures = picturesIn(readFileSync(from, 'utf8'));
    mkdirSync(to, { recursive: true });
    for (const [name, png] of pictures) writeFileSync(path.join(to, `${name}.png`), png);
    console.log(`${pictures.size} pictures`);
    return pictures.size === 0 ? 1 : 0;
  }
  console.error('usage: run.ts write <folder> | run.ts read <log> <folder>');
  return 2;
}

process.exitCode = main();
