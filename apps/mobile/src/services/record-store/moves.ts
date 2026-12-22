/** The states of a household on the phone (sync-protocol section 3). */
export type State = 'draft' | 'saved' | 'sending' | 'received' | 'held' | 'secured' | 'trimmed';

export interface Move {
  /** Null is a household that is not there yet. */
  readonly from: State | null;
  readonly to: State;
  readonly trigger: string;
}

/** Every allowed move, in the order of the table. Every other move is refused. */
export const MOVES: readonly Move[] = [
  { from: null, to: 'draft', trigger: 'Add household' },
  { from: 'draft', to: 'saved', trigger: 'Save' },
  { from: 'saved', to: 'saved', trigger: 'A change, saved as the next revision' },
  { from: 'saved', to: 'sending', trigger: 'A sync run picks the record' },
  { from: 'sending', to: 'saved', trigger: 'No receipt, or one that fails a check' },
  { from: 'sending', to: 'received', trigger: 'A receipt that passes the checks' },
  { from: 'sending', to: 'held', trigger: 'The same, marked held' },
  { from: 'held', to: 'received', trigger: 'The check-in lists it as released' },
  { from: 'received', to: 'secured', trigger: 'A signed secured marker covers its receipt' },
  { from: 'held', to: 'secured', trigger: 'A signed secured marker covers its receipt' },
  { from: 'secured', to: 'trimmed', trigger: 'The trim time has passed and the server holds it' },
  { from: 'received', to: 'saved', trigger: 'A signed resend instruction' },
  { from: 'held', to: 'saved', trigger: 'A signed resend instruction' },
  { from: 'secured', to: 'saved', trigger: 'A signed resend instruction or held list' },
];

/** The moves that this build knows how to make. S16 and S17 add theirs. */
const MADE_HERE: readonly (readonly [State | null, State])[] = [
  [null, 'draft'],
  ['draft', 'saved'],
  ['saved', 'sending'],
  ['sending', 'saved'],
  ['sending', 'received'],
  ['sending', 'held'],
];

export class MoveRefused extends Error {
  constructor(from: State | null, to: State) {
    super(`a household never goes from ${from ?? 'nothing'} to ${to}`);
    this.name = 'MoveRefused';
  }
}

export const isAllowed = (from: State | null, to: State): boolean =>
  MOVES.some((move) => move.from === from && move.to === to);

/** Gives the state to write down. The one way to it. */
export function move<To extends State>(from: State | null, to: To): To {
  const isMade = MADE_HERE.some(([one, other]) => one === from && other === to);
  if (!isAllowed(from, to) || !isMade) throw new MoveRefused(from, to);
  return to;
}
