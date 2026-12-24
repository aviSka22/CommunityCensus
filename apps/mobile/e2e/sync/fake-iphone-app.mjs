/**
 * The app of the played iPhone, a program of this machine as on a real simulator: it opens one
 * address after another, from the one with this number on, until a signal ends it.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { setTimeout as pause } from 'node:timers/promises';

import { open } from './fake-pages.mjs';
import { killed, links, running } from './fake-phone.mjs';

const LOOK_MS = 5;

// It never ends by itself, so the one before was ended.
if (existsSync(running)) killed();
writeFileSync(running, `${process.pid}`);
for (let next = Number(process.argv[2]); ; await pause(LOOK_MS)) {
  const given = readFileSync(links, 'utf8').trimEnd().split('\n');
  for (; next < given.length; next += 1) await open(given[next]);
}
