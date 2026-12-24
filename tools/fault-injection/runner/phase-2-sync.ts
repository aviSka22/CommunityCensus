/**
 * What the sync engine of Phase 2 asks a server, for tools/fixtures/record: packed batches of 1 to
 * 20 households, one of them again after a lost reply, and the upload credential, where the
 * sign-in is over, where the member was switched off, and for one who shares the phone.
 *
 *   phase-2-sync.ts <the member's number> <a command that prints the newest code for it>
 */
import { execFileSync } from 'node:child_process';

import { PhoneFolder } from '@/storage/node/phone';

import { HOUSEHOLDS_20, seededHouseholds } from './households';
import { TestPhone } from './phone';
import { register } from './register';

const [, , mobile = '', command = '', ...words] = process.argv;
/** Families whom nobody has asked yet: `splice(0, 3)` are the next three. */
const families = [...seededHouseholds(2, 26)];

const phone = new TestPhone(new PhoneFolder());
await phone.start();
await phone.signIn(mobile, () => execFileSync(command, words, { encoding: 'utf8' }).trim());
const { memberId: first } = phone.app;

// As many as go in one request where a slow connection takes no more. In between, the token is over.
for (const size of [1, 2, 5, 10]) {
  if (size === 5) await register.change(first, 'session_run_out');
  await phone.save(families.splice(0, size));
  await phone.sendsTheRest({ received: size });
}
await phone.save(HOUSEHOLDS_20);
phone.faults.push('cut-before-reply');
await phone.sync();
await phone.sendsTheRest({ already_held: 20 });

await phone.save(families.splice(0, 2));
await register.change(first, 'session_over');
await phone.sync();
await phone.mustHold({ received: 38, held: 2, onServer: 40 });

// Another member signs in, and the households of the first one go without them.
await phone.signInAs(first);
await phone.save(families.splice(0, 3));
await phone.signInAs();
await phone.save(families.splice(0, 2));
await phone.sync();
await phone.mustHold({ received: 2, onServer: 2 });
await phone.mustHold({ received: 38, held: 5, onServer: 43 }, first);

await phone.save(families.splice(0, 1));
await register.change(phone.app.memberId, 'switched_off');
await phone.sync();
await phone.mustHold({ received: 2, held: 1, onServer: 3 });
