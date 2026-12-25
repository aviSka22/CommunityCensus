#!/usr/bin/env node
/** Stands in for `maestro`, with the phone of `fake-phone.mjs` in front of it. */
import { readFileSync } from 'node:fs';
import path from 'node:path';

import {
  change,
  enter,
  fault,
  install,
  isClosed,
  phone,
  send,
  signIn,
  told,
} from './fake-phone.mjs';

const words = process.argv.slice(2);
const given = Object.fromEntries(
  words.flatMap((word, at) => (words[at - 1] === '--env' ? [word.split('=')] : [])),
);
const steps = JSON.parse(readFileSync(words.at(-1), 'utf8').split('\n---\n')[1]);

const holds = async ({ ALL, WAITING, RECEIVED }) => {
  await send();
  const { saved, received } = phone();
  return (
    `${saved.length}` === WAITING &&
    `${received.length}` === RECEIVED &&
    `${saved.length + received.length}` === ALL
  );
};

/** Whether the flow finds what it looks for. */
const FLOWS = {
  fresh: () => {
    install();
    return !phone().offline;
  },
  'ask-for-code': ({ MOBILE }) => {
    change(() => ({ asked: MOBILE }));
    return true;
  },
  // The code of the played server is the number that it was sent to, cut short.
  'enter-code': async ({ CODE }) => {
    const { asked } = phone();
    if (!asked.endsWith(CODE)) return false;
    signIn(asked);
    await send();
    return true;
  },
  // By its address, from wherever the app stands (S18). So it asks for a run, as each address does.
  'sign-in-again': async () => {
    await send();
    change(() => ({ page: 'mobile' }));
    return !isClosed();
  },
  households: () => {
    enter();
    return phone().offline || 'FAKE_IPHONE' in process.env;
  },
  holds,
  filled: () => true,
  save: ({ COUNT }) => {
    enter(1);
    return `${phone().saved.length}` === COUNT;
  },
  'change-saved': () => fault !== 'offers no change' && phone().saved.length > 0,
  'back-home': () => true,
  counts: async (given) => (await holds(given)) && fault !== 'Home counts one too few',
  'sync-now': async () => {
    await send();
    return !phone().offline;
  },
};

process.stdout.write('Running on a phone\n');
change(() => ({ helper: true }));
for (const { runFlow } of steps) {
  const name = path.basename(runFlow.file, '.yaml');
  const env = { ...given, ...runFlow.env };
  told(`maestro ${name} ${Object.values(runFlow.env ?? {}).join(' ')}`.trim());
  if (!(await FLOWS[name](env))) {
    process.stdout.write(`${name} failed\n`);
    process.exitCode = 1;
    break;
  }
}
