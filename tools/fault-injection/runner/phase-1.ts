/**
 * All that the app of Phase 1 ever asks a server, for tools/fixtures/record: the sign-in, a batch,
 * the same batch again, a session that has run out, and a member who was switched off.
 *
 *   phase-1.ts <the member's number> <a command that prints the newest code for it>
 */
import { execFileSync } from 'node:child_process';

import { PhoneFolder } from '@/storage/node/phone';

import { HOUSEHOLDS_20, seededHouseholds } from './households';
import { TestPhone } from './phone';
import { register } from './register';

const [, , mobile = '', command = '', ...words] = process.argv;

const phone = new TestPhone(new PhoneFolder());
await phone.signIn(mobile, () => execFileSync(command, words, { encoding: 'utf8' }).trim());
await phone.start();
const { memberId } = phone.app;

await phone.save(HOUSEHOLDS_20);
phone.faults.push('cut-before-reply');
await phone.sync();
await phone.sendsTheRest({ already_held: 20 });

const more = seededHouseholds(1, 3);
await phone.save(more.slice(0, 2));
await register.change(memberId, 'session_run_out');
await phone.sendsTheRest({ received: 2 });

await phone.save(more.slice(2));
await register.change(memberId, 'switched_off');
await phone.sync();
await phone.mustHold({ received: 22, held: 1, onServer: 23 });
