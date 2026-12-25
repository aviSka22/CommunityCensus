/**
 * A call that comes in while a form is open. The emulator's own console makes it, and from there on
 * the phone's radio, its dialler and its call screen do what they do for any call.
 */
import { setTimeout as pause } from 'node:timers/promises';

import { adb, airplaneMode, shell } from '../adb.ts';

import { input } from './phone.ts';

/** So often the phone is asked whether it has come so far, half a second apart. */
const LOOKS = Number(process.env['FORM_CALL_LOOKS'] ?? 120);
const BETWEEN_MS = 500;
/** Not the number of anybody (S01). */
const CALLER = '0123456789';
const onTheLine = (does: 'call' | 'cancel') => adb(['emu', 'gsm', does, CALLER]);

/** What Android's own list says of its calls and of its radio, once for each card. */
const telephony = () => `${shell('dumpsys telephony.registry')}`;
const NO_CALL = 0;
const RINGING = 1;
const ANSWERED = 2;
const stateNow = () =>
  Math.max(...[...telephony().matchAll(/^ *mCallState=(\d)/gm)].map(([, one]) => Number(one)));
const isNow = (state: number) => () => stateNow() === state;
/**
 * When Android's service for calls last had one that was taken, as its log says it. The radio's own
 * list once went on ringing while the call was taken, and also when it was over.
 */
const lastTaken = () => `${shell("dumpsys telecom | grep 'Enter SIM_CALL' | tail -1 || true")}`;
/** Its list of calls, and right behind it the next list where there is none. */
const isOver = () =>
  isNow(NO_CALL)() ||
  /mCalls:\s*mCallAudioManager:/.test(`${shell("dumpsys telecom | grep -A1 'mCalls:' || true")}`);

/**
 * Android's service for calls hears of one a little after the radio, and a key before that does
 * nothing, so the key comes again after so many looks. It is the one that never ends a call: that
 * of a headset takes one, and hangs up when it comes again.
 */
const LOOKS_FOR_A_KEY = 6;
/** The emulator once ended a call a second after it was taken. Whoever calls then calls again. */
const CALLS = 3;
async function takeTheCall(takenBefore: string) {
  let look = 0;
  let calls = 1;
  await until('the call is answered', () => {
    const state = stateNow();
    if (state === ANSWERED || lastTaken() !== takenBefore) return true;
    const isTime = look % LOOKS_FOR_A_KEY === 0;
    look += 1;
    if (state === RINGING && isTime) input('keyevent KEYCODE_CALL');
    if (state === NO_CALL && isTime && calls < CALLS) {
      onTheLine('call');
      calls += 1;
    }
    return false;
  }).catch((failure: unknown) => {
    const said = shell("dumpsys telecom | grep -iE 'call|ring|state' | head -40 || true");
    throw new Error(`${String(failure)}\n${said}`, { cause: failure });
  });
}
const canBeCalled = () => /^ *mServiceState=\{mVoiceRegState=0\b/m.test(telephony());

const isRunning = (appId: string) => `${shell(`pidof ${appId} || true`)}`.trim() !== '';
/** As Android does when it needs the memory: it takes only an app that is out of sight. */
function isEndedBehind(appId: string): boolean {
  shell(`am kill ${appId}`);
  return !isRunning(appId);
}

async function until(what: string, isSo: () => boolean) {
  for (let look = 1; !isSo(); look += 1) {
    if (look >= LOOKS) throw new Error(`${what}: that did not come to be`);
    await pause(BETWEEN_MS);
  }
}

/**
 * The member takes a call, goes to the phone's first screen with it, and Android ends the app
 * meanwhile. Nobody can be called in aeroplane mode, so it is off for that time.
 */
export async function endedByACall(appId: string) {
  if (!isRunning(appId)) throw new Error('the app did not run when the call came');
  airplaneMode(false);
  try {
    await until('the phone can be called', canBeCalled);
    const takenBefore = lastTaken();
    onTheLine('call');
    await until('the phone rings', isNow(RINGING));
    await takeTheCall(takenBefore);
    input('keyevent KEYCODE_HOME');
    await until('the app is out of sight and ended', () => isEndedBehind(appId));
  } finally {
    onTheLine('cancel');
    airplaneMode(true);
  }
  await until('the call is over', isOver);
}
