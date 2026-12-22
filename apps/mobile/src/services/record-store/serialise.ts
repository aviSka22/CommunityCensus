import type { RecordContent } from './types';

export const BYTE_FORMAT = 1;

/** Names where the content is not format 1, by its keys, and never what stands there. */
export class NotRecordable extends Error {
  constructor(where: string) {
    super(`not byte format 1 at ${where}`);
    this.name = 'NotRecordable';
  }
}

type Json = string | number | null | readonly Json[] | { readonly [key: string]: Json };
/** Gives the value as it is written down, or refuses it. */
type Shape = (value: unknown, where: string) => Json;

const LONE_SURROGATE = /[\uD800-\uDFFF]/gu;
/**
 * Control characters, one of which no database takes in a text, and Unicode's spaces. The joiners
 * of Kannada (U+200C, U+200D) are neither.
 */
const SPACES =
  /[\u0000-\u0020\u007F-\u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000\uFEFF]+/g;

/** Text as it is saved: Unicode NFC, no space at either end, one space between words. */
export const tidyText = (text: string): string =>
  text
    .replace(LONE_SURROGATE, '\uFFFD')
    .normalize('NFC')
    .replace(SPACES, ' ')
    .replace(/^ | $/g, '');

const CODE = /^[a-z][a-z0-9_]*$/;

const written =
  (pattern: RegExp): Shape =>
  (value, where) => {
    if (typeof value !== 'string' || !pattern.test(value)) throw new NotRecordable(where);
    return value;
  };
const code = written(CODE);
const uuid = written(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
const newId = written(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
const date = written(/^\d{4}-\d{2}-\d{2}$/);
const time = written(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);

const whole =
  (from: number, to = Number.MAX_SAFE_INTEGER): Shape =>
  (value, where) => {
    if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < from || value > to) {
      throw new NotRecordable(where);
    }
    return value;
  };

function listOf(shape: Shape, value: unknown, where: string): Json[] {
  if (!Array.isArray(value)) throw new NotRecordable(where);
  return value.map((one: unknown, place) => shape(one, `${where}.${place}`));
}

/** Several codes have no order of their own, so they are written in one. */
const codes: Shape = (value, where) => {
  const all = listOf(code, value, where);
  if (new Set(all).size !== all.length) throw new NotRecordable(where);
  return all.sort();
};

const isRow = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Exactly these keys. */
const object =
  (shapes: Readonly<Record<string, Shape>>): Shape =>
  (value, where) => {
    if (!isRow(value)) throw new NotRecordable(where);
    const stranger = Object.keys(value).find((key) => !Object.hasOwn(shapes, key));
    if (stranger !== undefined) throw new NotRecordable(where);
    return Object.fromEntries(
      Object.entries(shapes).map(([key, shape]) => [key, shape(value[key], `${where}.${key}`)]),
    );
  };

const birthDate = object({ birth_date: date });
const age = object({ age: whole(0) });

const answer: Shape = (value, where) => {
  if (value === null) return null;
  // What was only spaces is no answer.
  if (typeof value === 'string') return tidyText(value) || null;
  if (typeof value === 'number') return whole(Number.MIN_SAFE_INTEGER)(value, where);
  if (Array.isArray(value)) return codes(value, where);
  return isRow(value) && 'age' in value ? age(value, where) : birthDate(value, where);
};

const answers: Shape = (value, where) => {
  if (!isRow(value)) throw new NotRecordable(where);
  return Object.fromEntries(
    Object.entries(value).map(([key, one]) => {
      if (!CODE.test(key)) throw new NotRecordable(where);
      return [key, answer(one, `${where}.${key}`)];
    }),
  );
};

const reading = object({
  lat_ud: whole(-90_000_000, 90_000_000),
  lon_ud: whole(-180_000_000, 180_000_000),
  accuracy_m: whole(0),
  at: time,
});
const noReading = object({
  reason: written(
    /^(rule_off|no_reading|no_signal_indoors|permission_refused|entered_later|met_elsewhere)$/,
  ),
});

const record = object({
  format: whole(BYTE_FORMAT, BYTE_FORMAT),
  record_id: newId,
  rev: whole(1),
  reference: written(/^[0-9A-Z]+-\d{4,}$/),
  form_version: whole(1),
  member_id: uuid,
  device_id: uuid,
  app: object({ build: whole(0), version: written(/^[0-9A-Za-z.+-]+$/) }),
  saved_at: time,
  consent: object({ at: time, notice_version: whole(1) }),
  place: object({ district_id: uuid, taluk_id: uuid, hobli_id: uuid, village_id: uuid }),
  answers,
  persons: (value, where) => listOf(object({ id: newId, answers }), value, where),
  location: (value, where) =>
    (isRow(value) && 'reason' in value ? noReading : reading)(value, where),
  flags: codes,
  at_home: written(/^(yes|no)$/),
});

/** Keys in the order of their code points and no white space, so that equal means equal bytes. */
function canonical(value: Json): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (typeof value !== 'object' || value === null) return JSON.stringify(value);
  const keys = Object.keys(value).sort();
  return `{${keys.map((key) => `${JSON.stringify(key)}:${canonical((value as Record<string, Json>)[key] ?? null)}`).join(',')}}`;
}

/** The bytes of one revision. Called once, at Save; nobody ever makes them again (ADR-0021). */
export const recordBytes = (content: RecordContent): Uint8Array =>
  new TextEncoder().encode(canonical(record(content, 'record')));
