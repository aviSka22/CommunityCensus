#!/usr/bin/env node
/** Stands in for `xcrun simctl`, with the phone of `fake-phone.mjs` as the simulator. */
import { writeFileSync } from 'node:fs';

import { told } from './fake-phone.mjs';

const [, verb, ...rest] = process.argv.slice(2);
told(['simctl', verb, ...rest].join(' '));
if (verb === 'io') writeFileSync(rest.at(-1), 'a picture');
