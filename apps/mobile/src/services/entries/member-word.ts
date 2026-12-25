import type { State } from '@/services/record-store/moves';

/** What the server has said of a household since its receipt (S17). */
export type ServerStatus =
  'released' | 'returned' | 'duplicate' | 'withdrawn' | 'corrected' | 'erased';

/** What stands beside the state of a household. It changes only what its member is told. */
export interface Flags {
  /** The server took it for its leader to look at, and has not said since that it is released. */
  readonly held: boolean;
  /** It was refused again and again, while others went through (S16). */
  readonly stuck: boolean;
  /** The server had an earlier revision already, so the later one stays on the phone. */
  readonly change_not_sent: boolean;
  /** Its newest word, as it came. One that this app does not know asks nothing of anybody. */
  readonly server_status: ServerStatus | (string & {}) | null;
}

export type Word = 'draft' | 'on_this_phone' | 'sending_now' | 'sent' | 'needs_attention';

/** The four words that a list is narrowed by. */
export type Chip = Exclude<Word, 'sending_now'>;
export const CHIPS: readonly Chip[] = ['draft', 'on_this_phone', 'sent', 'needs_attention'];

export interface MemberWord {
  readonly word: Word;
  /** Its leader is looking at it. That asks nothing of who collected it (PA-34). */
  readonly withLeader: boolean;
}

/**
 * The one place where a household's state becomes a word (design-system, section 6). "Needs
 * attention" is only for what the collector has to do something about.
 */
export function memberWord(state: State, flags: Flags): MemberWord {
  const { held, stuck, change_not_sent: isChangeLeft, server_status: said } = flags;
  if (state === 'draft') return { word: 'draft', withLeader: false };
  if (stuck || isChangeLeft || said === 'returned') {
    return { word: 'needs_attention', withLeader: false };
  }
  if (state === 'saved') return { word: 'on_this_phone', withLeader: false };
  if (state === 'sending') return { word: 'sending_now', withLeader: false };
  return { word: 'sent', withLeader: held || state === 'held' };
}

/** A household does not change its place in a list for the moment of a request. */
export const chipOf = ({ word }: MemberWord): Chip =>
  word === 'sending_now' ? 'on_this_phone' : word;
