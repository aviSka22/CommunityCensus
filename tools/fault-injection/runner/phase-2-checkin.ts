/**
 * What the check-in of Phase 2 asks a server, for tools/fixtures/record: on the session and on the
 * upload credential, for one member and for two who share the phone, with the households that wait
 * for a sign-in, and with a file that was set aside and the event that says so.
 *
 *   phase-2-checkin.ts <the member's number> <a command that prints the newest code for it>
 */
import { execFileSync } from 'node:child_process';

import { PhoneFolder } from '@/storage/node/phone';

import { seededHouseholds } from './households';
import { TestPhone } from './phone';
import { register } from './register';

const [, , mobile = '', command = '', ...words] = process.argv;
/** Families whom nobody has asked yet: `splice(0, 3)` are the next three. */
const families = [...seededHouseholds(3, 10)];

const phone = new TestPhone(new PhoneFolder());
await phone.start();
await phone.signIn(mobile, () => execFileSync(command, words, { encoding: 'utf8' }).trim());
const { memberId: first } = phone.app;

// The first one has nothing to tell, the second three households and the newest receipt.
await phone.sync();
await phone.save(families.splice(0, 3));
await phone.sendsTheRest({ received: 3 });

// Without a sign-in the server holds what comes, and the first check-in after the next one names it.
await register.change(first, 'session_over');
await phone.save(families.splice(0, 2));
await phone.sync();
await phone.mustHold({ received: 3, held: 2, onServer: 5 });
await phone.signInAs(first);
await phone.sync();

await phone.save(families.splice(0, 1));
await phone.sync();
await phone.mustHold({ received: 4, held: 2, onServer: 6 });

// The file that they are in opens no more, and the next households are in another one.
await phone.loseKey();
await phone.save(families.splice(0, 2));
await phone.sync();

// Another member signs in, and there are two in one run: each for the files of one member.
await phone.signInAs();
await phone.save(families.splice(0, 1));
await phone.sync();
await phone.mustHold({ received: 1, onServer: 1 });
await phone.close();
