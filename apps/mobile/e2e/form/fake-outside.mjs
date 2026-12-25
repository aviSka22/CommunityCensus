/** What comes from outside the app on the played phone: a call, and a storage without any room. */
import { perform } from './fake-forms.mjs';
import { closed, fault, phone } from './fake-phone.mjs';

/** The emulator's own console: `gsm call <number>` and `gsm cancel <number>`. */
export function onTheLine([, does]) {
  if (does === 'cancel') {
    if (fault !== 'the radio goes on ringing') phone.call = 0;
    phone.isCancelled = true;
  } else if (phone.hasFoundNetwork && fault !== 'no call comes') phone.call = 1;
}

/** Two cards, and below them what the phone remembers of earlier calls. */
function telephony() {
  const voice = phone.hasFoundNetwork ? '0(IN_SERVICE)' : '3(POWER_OFF)';
  // It is looked for only when aeroplane mode has ended.
  phone.hasFoundNetwork = !phone.offline;
  const cards = [phone.call, 0].map((call, card) =>
    [
      `  Phone Id=${card}`,
      `    mCallState=${call}`,
      `    mRingingCallState=${call === 1 ? 5 : 0}`,
      `    mServiceState={mVoiceRegState=${voice}, mDataRegState=${voice}}`,
    ].join('\n'),
  );
  return ['last known state:', ...cards, 'local logs:', '  before: mCallState=2', ''].join('\n');
}

/** Android ends the app behind the call. */
function endBehind() {
  if (!phone.isOutOfSight || fault === 'Android keeps the app') return;
  const [draft] = phone.drafts;
  if (fault === 'a call takes the last answer') draft.answers[draft.question] = 'given';
  if (fault === 'a call takes an earlier answer') draft.rest += 1;
  if (fault === 'a call takes the form') phone.drafts.shift();
  if (fault === 'a call leads back') draft.question = '-';
  phone.isOutOfSight = false;
  closed();
}

/** The script that takes all the room gives one answer meanwhile. */
function whileFull(script) {
  const [, words] = /^input (.*)$/m.exec(script);
  const [draft] = phone.drafts;
  if (fault === 'the storage is never full' || fault === 'a full phone writes all the same') {
    perform(words);
  } else phone.trouble = fault === 'nothing is said of it' ? null : 'space.full';
  if (fault === 'another trouble is said') phone.trouble = 'household.not_kept';
  if (fault === 'a failed write leaves a mark') draft.written += 1;
  if (fault === 'a failed write takes an answer') draft.rest += 1;
  if (fault === 'the storage is never full') return 'room\nroom\n';
  return fault === 'room comes free' ? 'full\nroom\n' : 'full\nfull\n';
}

/** What the phone says to this command, or null where it is none of these. */
export function outside(command) {
  const isKey = (name) => command === `input keyevent KEYCODE_${name}`;
  if (command === 'dumpsys telephony.registry') return telephony();
  if (command.startsWith('pidof')) {
    const isEnded = phone.address === null || fault === 'the app ends too early';
    return isEnded ? '' : '4711\n';
  }
  if (command.startsWith("dumpsys telecom | grep 'Enter SIM_CALL'")) {
    return phone.takenCalls > 0 ? `      03:48:5${phone.takenCalls}.909659 - Enter SIM_CALL\n` : '';
  }
  if (command.startsWith("dumpsys telecom | grep -A1 'mCalls:'")) {
    return phone.isCancelled ? '  mCalls: \n  mCallAudioManager:\n' : '  mCalls: \n    TC@1\n';
  }
  if (command.startsWith('dumpsys telecom')) return 'no call is known\n';
  if (isKey('CALL')) {
    // The service for calls has not heard of it when the first key comes.
    if (phone.isCallKnown && fault !== 'nobody answers') {
      const isLost = fault === 'a call ends at once' && !phone.hasLostACall;
      phone.hasLostACall = true;
      // The radio's list has it as taken, or, on a day like 25 December's, goes on ringing.
      if (fault === 'the radio goes on ringing') phone.takenCalls = 1;
      else phone.call = isLost ? 0 : 2;
    }
    phone.isCallKnown = phone.call === 1;
  } else if (isKey('HOME')) phone.isOutOfSight = true;
  else if (command.startsWith('am kill ')) endBehind();
  else if (command.startsWith('stat -f')) {
    return fault === 'there is hardly any room' ? '4000 4096\n' : '1310720 4096\n';
  } else if (command.includes('fallocate')) return whileFull(command);
  else return null;
  return '';
}
