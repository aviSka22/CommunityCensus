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
const isNow = (state: number) => () => {
  const states = [...telephony().matchAll(/^ *mCallState=(\d)/gm)].map(([, one]) => Number(one));
  return Math.max(...states) === state;
};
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
    onTheLine('call');
    await until('the phone rings', isNow(RINGING));
    input('keyevent KEYCODE_CALL');
    await until('the call is answered', isNow(ANSWERED));
    input('keyevent KEYCODE_HOME');
    await until('the app is out of sight and ended', () => isEndedBehind(appId));
  } finally {
    onTheLine('cancel');
    airplaneMode(true);
  }
  await until('the call is over', isNow(NO_CALL));
}
