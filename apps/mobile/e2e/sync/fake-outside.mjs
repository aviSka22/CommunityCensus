/** What adb does to the played phone beside its app: the clock, a full storage, the members' files. */
import { createHash } from 'node:crypto';

import { change, fault, NOTHING, phone, send } from './fake-phone.mjs';

const REFUSED = 1;
function refuse(why) {
  process.stderr.write(`${why}\n`);
  process.exitCode = REFUSED;
  return '';
}

/** What needs root goes through `su`, one command at a time. */
function asRoot(command) {
  if (fault === 'nobody may be root') return refuse('su: inaccessible or not found');
  if (fault === 'the phone goes away' && !phone().wasAway) {
    change(() => ({ isAway: true, wasAway: true }));
    return refuse('adb: device offline');
  }
  if (command.startsWith('date -u ')) return setClock(command.replace('date -u ', ''));
  return command.includes('/files/census-db') ? toFiles(command) : refuse(`sh: ${command}`);
}

/** `date -u 122410302026.15` */
function setClock(words) {
  const [, month, day, hour, minute, year, second] =
    /^(\d\d)(\d\d)(\d\d)(\d\d)(\d{4})\.(\d\d)$/.exec(words) ?? [];
  const time = Date.parse(`${year}-${month}-${day}T${hour}:${minute}:${second}Z`);
  if (fault !== 'the clock stays') change(() => ({ clock: time - Date.now() }));
  return '';
}

/** The script that takes all the room taps once meanwhile. */
async function whileFull() {
  const isFull = fault !== 'the storage is never full';
  change(() => ({ isFull }));
  if (fault !== 'the tap goes nowhere') await send();
  change(() => ({ isFull: false }));
  return isFull ? 'full\nfull\n' : 'room\nroom\n';
}

/** All that stands in the file of who is signed in. */
const content = () => Object.fromEntries(Object.keys(NOTHING).map((name) => [name, phone()[name]]));

/** What is done to the members' files in one command. */
function toFiles(command) {
  if (command.includes('md5sum')) {
    const sum = createHash('md5').update(JSON.stringify(content())).digest('hex');
    return `${sum}  member-${phone().member}.db\n`;
  }
  if (command.includes('mkdir')) change(() => ({ kept: content() }));
  else change(({ kept }) => (fault === 'the copy is not put back' ? {} : kept));
  return '';
}

/** What the phone says to this command, or null where it is none of these. */
export async function outside(command) {
  const [, inner] = /^su root sh -c '([^']*)'$/.exec(command) ?? [];
  if (inner !== undefined) return asRoot(inner);
  if (command.startsWith('settings put global auto_time')) return '';
  if (command === 'date +%s') return `${Math.floor((Date.now() + phone().clock) / 1000)}\n`;
  if (command.startsWith('stat -f')) return '1310720 4096\n';
  if (command.includes('fallocate')) return whileFull();
  return command === 'rm -f /data/local/tmp/full.*' ? '' : null;
}
