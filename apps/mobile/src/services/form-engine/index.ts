/**
 * The form engine (S11): what a definition and the answers so far ask, what is wrong with them,
 * and what the record says in the end. Functions only: it keeps nothing, writes nothing and knows
 * no screen. Nothing it is given is logged.
 */
export { ageOn, birthOrAgeOf, dayInIndia, type BirthOrAge } from './age';
export {
  chosenIn,
  isTapped,
  mobileIn,
  optionsOf,
  readAnswer,
  saidBy,
  type Said,
} from './answer-types';
export {
  checkAll,
  checkField,
  checkStep,
  notPassed,
  type HardCode,
  type HardProblem,
  type OnThisPhone,
  type Problems,
  type SoftCode,
  type SoftProblem,
} from './checks';
export { finalAnswers } from './final-answers';
export { ADULT, headOf, presets, type Presets } from './presets';
export {
  CORE,
  HEAD,
  STEPS,
  type FormDefinition,
  type Given,
  type Label,
  type Option,
  type Question,
  type Step,
} from './types';
export {
  newerNotUnderstood,
  understands,
  usableVersion,
  type DefinitionStore,
  type StoredVersion,
  type UsableVersion,
} from './understand';
export { buildView, type MemberView, type StepView, type View } from './view';
