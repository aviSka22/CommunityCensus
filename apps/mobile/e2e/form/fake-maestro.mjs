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
    phone.flags = phone.next ?? 'none';
    return `${phone.records}` === COUNT && !(fault === 'not counted' && phone.records === 7);
  },
  measured: () => phone.added > 0 && fault !== 'a receipt is wrong',
  decline: ({ COUNT }) => {
    if (fault === 'stores a no') phone.records += 1;
    return `${phone.records}` === COUNT || fault === 'stores a no';
  },
  preset: () => fault !== 'nothing is preset',
  'place-stands': () => fault !== 'no hobli comes',
  stopped: ({ FIELD, BUTTON }) =>
    fault !== 'half a place is saved' || FIELD !== 'place-taluk' || BUTTON !== 'save',
  enrolled: ({ COUNT }) => {
    save();
    return `${phone.records}` === COUNT;
  },
  filled: ({ FAMILY }) => {
    const all = ['family_over_15', 'head_under_18', 'same_name_twice'];
    const passed = fault === 'a flag is missing' ? all.slice(1) : all;
    phone.next = FAMILY === 'family-of-sixteen' ? passed.join(', ') : 'none';
    return true;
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
