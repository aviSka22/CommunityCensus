/**
 * A phone whose storage is really full. A file of the test's own takes nearly all the room at once,
 * without a byte of it being written. A second one takes the rest, and whatever Android then frees.
 * Both go before the phone is asked for anything else, also when this driver ends in between.
 */
import { shell } from '../adb.ts';

const FOLDER = '/data/local/tmp';
/** What the first file leaves for its own list of blocks. The second one takes it. */
const LEFT = 64 * 1024 * 1024;

/**
 * The proof is a file that cannot grow by one block. It is no short one, which could still grow
 * within its own entry. An app has the same room as this shell: Android keeps some for itself.
 */
const whileFull = (size: number, words: string, seconds: number) => `cd ${FOLDER} || exit 1
trap 'rm -f full.most; wait; rm -f full.*' EXIT
trap 'exit 1' HUP INT TERM
head -c 65536 /dev/zero >full.probe
fallocate -l ${size} full.most || exit 1
while [ -e full.most ]; do head -c 4194304 /dev/zero >>full.rest; done 2>/dev/null &
size() { stat -c %s full.probe; }
isFull() { was=$(size); head -c 4096 /dev/zero >>full.probe 2>/dev/null; [ "$(size)" = "$was" ]; }
left=100; until isFull || [ $left = 0 ]; do left=$((left - 1)); sleep 0.1; done
isFull && echo full || echo room
input ${words}
sleep ${seconds}
isFull && echo full || echo room`;

/** Gives these words of `input` while nothing can be written, and waits so long before there is room. */
export function inputWhileFull(words: string, seconds: number) {
  const [blocks = 0, size = 0] = `${shell(`stat -f -c '%a %S' ${FOLDER}`)}`
    .trim()
    .split(' ')
    .map(Number);
  const room = blocks * size;
  if (!(room > LEFT)) throw new Error(`the phone has room for ${room} bytes, too few to take away`);
  try {
    const said = `${shell(whileFull(room - LEFT, words, seconds))}`.trim().split(/\s+/).join(' ');
    if (said !== 'full full') throw new Error(`the storage before and after the answer: ${said}`);
  } finally {
    shell(`rm -f ${FOLDER}/full.*`);
  }
}
