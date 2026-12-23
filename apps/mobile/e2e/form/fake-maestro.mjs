#!/usr/bin/env node
/** Stands in for `maestro`, with the phone of `fake-phone.mjs` in front of it. */
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { fault, keep, phone, save, told } from './fake-phone.mjs';

phone.address = null;
phone.helper = true;
const steps = JSON.parse(readFileSync(process.argv.at(-1), 'utf8').split('\n---\n')[1]);

/** Whether the flow finds what it looks for. */
const FLOWS = {
  offline: () => phone.offline,
  agree: () => (phone.added += 1),
  save: ({ COUNT }) => {
    save();
    return `${phone.records}` === COUNT && !(fault === 'not counted' && phone.records === 7);
  },
  measured: () => phone.added > 0 && fault !== 'a receipt is wrong',
  decline: ({ COUNT }) => {
    if (fault === 'stores a no') phone.records += 1;
    return `${phone.records}` === COUNT || fault === 'stores a no';
  },
  holds: ({ COUNT }) => `${phone.records}` === COUNT && phone.half === 0 && phone.form === null,
};

for (const { runFlow } of steps) {
  const name = path.basename(runFlow.file, '.yaml');
  told(`maestro ${name} ${Object.values(runFlow.env ?? {}).join(' ')}`.trim());
  if (!(FLOWS[name]?.(runFlow.env) ?? true)) {
    process.stdout.write(`${name} failed\n`);
    process.exitCode = 1;
    break;
  }
}
keep();
