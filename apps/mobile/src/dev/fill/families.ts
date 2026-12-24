/**
 * Families without end, out of the few of `tools/synthetic/`. Where a phone holds a number or the
 * name of a head already, the app asks whether it is the same family (S15). So a flow that is not
 * about that page enters a family that nobody has entered on the phone before. The driver of the
 * flows counts by this file too, and runs it without the app: it imports nothing.
 */
interface Family {
  readonly answers: Readonly<Record<string, unknown>>;
}

/** They stand before the initial that a name of the fixtures has. */
const INITIALS = 'ಎ. ಬಿ. ಸಿ. ಡಿ. ಜಿ. ಎಚ್. ಕೆ. ಎಂ. ಎನ್. ಪಿ. ಆರ್. ಎಸ್. ಟಿ. ವಿ.'.split(' ');
/** Ten digits, of which the first is a 0: no Indian mobile number begins with one. */
const NUMBERS = 1_000_000_000;
/** It has no factor in common with that, so a number comes again only after all the others. */
const STEP = 7_654_321;

/** None for 0, then each of them alone, then two together, and so on: never the same again. */
function initials(round: number): string {
  let [left, said] = [round, ''];
  while (left > 0) {
    left -= 1;
    said = `${INITIALS[left % INITIALS.length]} ${said}`;
    left = Math.floor(left / INITIALS.length);
  }
  return said;
}

/**
 * Family `number`, from 0: first come these, and after the last of them others who live in the same
 * way, each with a head of another name and with another mobile number.
 */
export function familyNumber<One extends Family>(number: number, these: readonly One[]): One {
  const one = these[number % these.length];
  if (one === undefined) throw new Error(`There is no family ${number}.`);
  const round = Math.floor(number / these.length);
  const { head_name: name, mobile } = one.answers;
  const counted = (Number(mobile) + round * STEP) % NUMBERS;
  return {
    ...one,
    answers: {
      ...one.answers,
      head_name: `${initials(round)}${name as string}`,
      mobile: `${counted}`.padStart(10, '0'),
    },
  };
}
