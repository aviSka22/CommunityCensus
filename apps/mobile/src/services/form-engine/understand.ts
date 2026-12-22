import { listsOptions, optionsOf } from './answer-types';
import { QUESTION_TYPES, STEPS, type FormDefinition, type Question } from './types';
import { inScreenOrder } from './view';

type Fits = (value: unknown) => boolean;
type Shape = Readonly<Record<string, Fits>>;

const isRow = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** An object with these parts and no other. The second ones may be left out. */
function parts(always: Shape, sometimes: Shape = {}): Fits {
  const known = new Map(Object.entries({ ...always, ...sometimes }));
  return (value) =>
    isRow(value) &&
    Object.keys(always).every((part) => Object.hasOwn(value, part)) &&
    Object.entries(value).every(([part, given]) => known.get(part)?.(given) === true);
}
const listOf =
  (fits: Fits): Fits =>
  (value) =>
    Array.isArray(value) && value.length > 0 && value.every(fits);
const oneOf =
  (known: readonly unknown[]): Fits =>
  (value) =>
    known.includes(value);
const isText: Fits = (value) => typeof value === 'string' && value.trim() !== '';
const isCode: Fits = (value) => typeof value === 'string' && /^[a-z][a-z0-9_]*$/.test(value);
const whole =
  (from: number): Fits =>
  (value) =>
    Number.isSafeInteger(value) && (value as number) >= from;

const label = { kn: isText, en: isText };
const marks = { retired: oneOf([true]), placeholder: oneOf([true]) };
const always = {
  code: isCode,
  type: oneOf(QUESTION_TYPES),
  core: oneOf([true, false]),
  mandatory: oneOf([true, false]),
  label: parts(label),
};
const sometimes = {
  condition: parts({ question: isCode, when: oneOf(['has', 'has_not']), option: isCode }),
  options: listOf(parts({ code: isCode, ...label }, marks)),
};
const isOfHousehold = parts(
  { ...always, scope: oneOf(['household']) },
  { ...sometimes, step: oneOf(STEPS.filter((step) => step !== 'place')) },
);
const isOfMember = parts(
  { ...always, scope: oneOf(['member']) },
  { ...sometimes, ask_age: parts({}, { min: whole(0), max: whole(0) }) },
);
const isFormatOne = parts({
  format: oneOf([1]),
  version_no: whole(1),
  based_on: (value) => value === null || whole(1)(value),
  consent: parts({
    notice_version: whole(1),
    text: parts(label),
    count_question: isCode,
    contact_question: isCode,
  }),
  lists: parts({
    sub_community: listOf(
      parts({ code: isCode, ...label }, { ...marks, other_text: oneOf([true]) }),
    ),
  }),
  questions: listOf((value) => isOfHousehold(value) || isOfMember(value)),
});

const areDifferent = (codes: readonly string[]) => new Set(codes).size === codes.length;

/** Whether what the questions say of each other is there, and earlier on the screen. */
function hangsTogether(definition: FormDefinition): boolean {
  const before = new Map<string, Question>();
  for (const question of inScreenOrder(definition)) {
    const { code, scope, type, options, condition } = question;
    if (before.has(code) || listsOptions(type) !== (options !== undefined)) return false;
    if (!areDifferent(optionsOf(definition, question).map((option) => option.code))) return false;
    if (condition !== undefined) {
      const named = before.get(condition.question);
      if (named === undefined || (named.scope === 'member' && scope === 'household')) return false;
      if (!optionsOf(definition, named).some((option) => option.code === condition.option)) {
        return false;
      }
    }
    before.set(code, question);
  }
  const { count_question: count, contact_question: contact } = definition.consent;
  return [count, contact].every((code) => before.get(code)?.step === 'consent');
}

/**
 * Whether this build can draw all of a definition. False for a newer format, a type, a step or a
 * condition that it does not know, and for a definition with a fault that the server's validator
 * let through: the engine never shows half a form.
 */
export const understands = (definition: unknown): definition is FormDefinition =>
  isFormatOne(definition) && hangsTogether(definition as FormDefinition);

/** One version of the form that the phone holds (S10). */
export interface StoredVersion {
  readonly versionNo: number;
  /** `testing` is given only to phones of the test group, and is used there at once. */
  readonly status: 'testing' | 'published' | 'withdrawn';
  /** From when new forms are begun on it. */
  readonly startsAt: string | null;
  /** The file as it was read, not looked at yet. */
  readonly definition: unknown;
}
export interface DefinitionStore {
  versions(): readonly StoredVersion[];
}
export interface UsableVersion extends StoredVersion {
  readonly definition: FormDefinition;
}

const isUnderstood = (version: StoredVersion): version is UsableVersion =>
  understands(version.definition);

/**
 * The version for a form that is begun now: the newest one that has started and that this build
 * understands. Where there is none, as on a phone whose clock is years behind, it is the oldest
 * one understood, for version 1 comes with the app: a form never keeps anyone from collecting.
 */
export function usableVersion(store: DefinitionStore, now: Date): UsableVersion {
  const oldestFirst = [...store.versions()].sort((a, b) => a.versionNo - b.versionNo);
  const hasStarted = ({ status, startsAt }: StoredVersion) =>
    status === 'testing' ||
    (status === 'published' && startsAt !== null && Date.parse(startsAt) <= now.getTime());
  const version =
    oldestFirst.filter(hasStarted).reverse().find(isUnderstood) ?? oldestFirst.find(isUnderstood);
  if (version === undefined) throw new Error('No version of the form is understood.');
  return version;
}

/**
 * The versions that are newer than the one in use because this build does not know all that they
 * ask. They wait for a newer app, and the self-check screen says so.
 */
export function newerNotUnderstood(store: DefinitionStore, now: Date): readonly number[] {
  const used = usableVersion(store, now).versionNo;
  return store
    .versions()
    .filter(
      (version) =>
        version.versionNo > used && version.status !== 'withdrawn' && !isUnderstood(version),
    )
    .map(({ versionNo }) => versionNo);
}
