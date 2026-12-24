/** @jest-environment node */
import {
  checkHeld,
  checkInstruction,
  checkMarker,
  heldText,
  instructionText,
  markerText,
} from './checkin-check';
import { trustedKeys } from './keys';

import reference from '../../../../../data/reference/receipt/checkin-vectors.json';

const { secured, resend, held } = reference;
const keys = trustedKeys(reference.trusted_keys);
const MARKER_HERE = {
  keys,
  ledgerEpoch: secured.phone_holds.ledger_epoch,
  securedUpTo: secured.phone_holds.secured_up_to,
  acceptsStandin: secured.phone_holds.accepts_standin,
};
const INSTRUCTION_HERE = { keys, ledgerEpoch: resend.phone_holds.ledger_epoch };
const HELD_HERE = { keys, serverTime: held.phone_holds.server_time };

type Marker = Parameters<typeof markerText>[0];
const markers = secured.vectors.map((one) => ({ ...one, answer: one.answer as Marker }));
const named = <One extends { readonly name: string }>(all: readonly One[]) =>
  all.map((one) => [one.name, one] as const);
function answerOf<One extends { readonly name: string; readonly answer: object }>(
  all: readonly One[],
  name: string,
): One['answer'] {
  const found = all.find((one) => one.name === name);
  if (found === undefined) throw new Error(`There is no vector ${name}.`);
  return found.answer;
}

describe('the parts of data/reference/receipt: the same text as the server signs, and its verdict', () => {
  it.each(named(markers))('marker %s', (_name, { answer, signed_text, fails }) => {
    expect(markerText(answer)).toBe(signed_text);
    expect(checkMarker(answer, MARKER_HERE)).toEqual(fails ?? answer);
  });

  it.each(named(resend.vectors))('instruction %s', (_name, { answer, signed_text, fails }) => {
    expect(instructionText(answer)).toBe(signed_text);
    expect(checkInstruction(answer, INSTRUCTION_HERE)).toEqual(fails ?? answer);
  });

  it.each(named(held.vectors))('held list %s', (_name, { answer, signed_text, fails }) => {
    expect(heldText(answer)).toBe(signed_text);
    expect(checkHeld(answer, HELD_HERE)).toEqual(fails ?? answer);
  });

  it('show every check of each part', () => {
    const failsIn = (all: readonly { readonly fails: string | null }[]) =>
      [...new Set(all.flatMap(({ fails }) => fails ?? []))].sort();
    expect(failsIn(markers)).toEqual(
      ['key_id', 'ledger_epoch', 'secured_up_to', 'signature', 'source'].sort(),
    );
    expect(failsIn(resend.vectors)).toEqual(['key_id', 'ledger_epoch', 'signature']);
    expect(failsIn(held.vectors)).toEqual(['key_id', 'server_time', 'signature']);
  });
});

describe('a marker', () => {
  const good = answerOf(markers, 'higher-number');
  const standin = answerOf(markers, 'stand-in');

  it('of a stand-in counts only for a build that takes one, and every other check holds there', () => {
    const tests = { ...MARKER_HERE, acceptsStandin: true };
    expect(checkMarker(standin, tests)).toBe(standin);
    for (const { name, answer, fails } of markers) {
      if (name !== 'stand-in') expect(checkMarker(answer, tests)).toEqual(fails ?? answer);
    }
  });

  it('of no source that this build knows is none, though the server signed it', () => {
    // Nobody signs such a one today, so the text is made to fit the signature of a good one.
    const other = { ...good, source: 'somewhere' };
    expect(checkMarker(other, { ...MARKER_HERE, acceptsStandin: true })).toBe('signature');
  });

  it('stops at the first check that fails, in the order of the document', () => {
    const lower = answerOf(markers, 'lower-number');
    const here = { ...MARKER_HERE, ledgerEpoch: 9 };
    const nobody = { ...lower, key_id: 'nobody' };
    expect(checkMarker({ ...nobody, signature: good.signature }, here)).toBe('key_id');
    expect(checkMarker({ ...lower, signature: good.signature }, here)).toBe('signature');
    expect(checkMarker(lower, here)).toBe('ledger_epoch');
    expect(checkMarker(standin, { ...MARKER_HERE, securedUpTo: 2 ** 40 })).toBe('secured_up_to');
  });
});

describe('what is no such part at all', () => {
  const parts = [
    { what: 'marker', good: answerOf(markers, 'higher-number'), here: MARKER_HERE },
    { what: 'instruction', good: answerOf(resend.vectors, 'next-epoch'), here: INSTRUCTION_HERE },
    { what: 'held list', good: answerOf(held.vectors, 'all-are-held'), here: HELD_HERE },
  ];
  const check: Readonly<Record<string, (said: unknown) => unknown>> = {
    marker: (said) => checkMarker(said, MARKER_HERE),
    instruction: (said) => checkInstruction(said, INSTRUCTION_HERE),
    'held list': (said) => checkHeld(said, HELD_HERE),
  };

  it.each(parts)('is no $what', ({ what, good }) => {
    const verdict = (said: unknown) => check[what]?.(said);
    expect(verdict(good)).toBe(good);
    const without = Object.keys(good).map((name) => ({ ...good, [name]: undefined }));
    const asText = Object.entries(good)
      .filter(([, value]) => typeof value === 'number')
      .map(([name, value]) => ({ ...good, [name]: `${value}` }));
    const others = [undefined, null, 'signed', 7, [good], {}];
    for (const said of [...others, ...without, ...asText]) expect(verdict(said)).toBe('unreadable');
  });

  it('is no list when something in it is no household', () => {
    const good = answerOf(held.vectors, 'all-are-held');
    const [first] = good.records;
    for (const one of [null, 'a', {}, { ...first, payload_hash: undefined }]) {
      const said = { ...good, records: [...good.records, one] };
      expect(checkHeld(said, HELD_HERE)).toBe('unreadable');
    }
    expect(checkHeld({ ...good, records: first }, HELD_HERE)).toBe('unreadable');
  });
});
