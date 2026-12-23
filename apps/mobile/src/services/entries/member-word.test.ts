import type { State } from '@/services/record-store/moves';

import { chipOf, CHIPS, memberWord, type Flags, type Word } from './member-word';

const NONE: Flags = { held: false, stuck: false, change_not_sent: false, server_status: null };

/** Design-system, section 6: the word without any flag, and whether the server has the household. */
const WORDS: Readonly<Record<State, readonly [Word, boolean]>> = {
  draft: ['draft', false],
  saved: ['on_this_phone', false],
  sending: ['sending_now', false],
  received: ['sent', true],
  held: ['sent', true],
  secured: ['sent', true],
  trimmed: ['sent', true],
};
const STATES = Object.keys(WORDS) as State[];
const STATUSES = ['released', 'returned', 'duplicate', 'withdrawn', 'corrected', 'erased'] as const;
const YES_AND_NO = [false, true];

describe('the word for a household', () => {
  it.each(STATES)('without any flag is that of the state: %s', (state) => {
    const withLeader = state === 'held';
    expect(memberWord(state, NONE)).toEqual({ word: WORDS[state][0], withLeader });
  });

  it('is told for each state with every meeting of the flags', () => {
    let count = 0;
    for (const state of STATES) {
      const [word, isWithTheServer] = WORDS[state];
      for (const held of YES_AND_NO) {
        for (const stuck of YES_AND_NO) {
          for (const change_not_sent of YES_AND_NO) {
            for (const server_status of [null, ...STATUSES]) {
              const asksSomething = stuck || change_not_sent || server_status === 'returned';
              const isToldOf = state !== 'draft' && asksSomething;
              expect({
                state,
                ...memberWord(state, { held, stuck, change_not_sent, server_status }),
              }).toEqual({
                state,
                word: isToldOf ? 'needs_attention' : word,
                withLeader: !isToldOf && isWithTheServer && (held || state === 'held'),
              });
              count += 1;
            }
          }
        }
      }
    }
    expect(count).toBe(7 * 2 * 2 * 2 * 7);
  });

  it('is a calm one for a household that is with its leader', () => {
    for (const state of ['received', 'held', 'secured', 'trimmed'] as const) {
      expect(memberWord(state, { ...NONE, held: true })).toEqual({
        word: 'sent',
        withLeader: true,
      });
    }
  });

  it('is a calm one too for a later word of the server that this app does not know', () => {
    const said = { ...NONE, server_status: 'something_new' };
    expect(memberWord('secured', said)).toEqual({ word: 'sent', withLeader: false });
  });

  it('stands under one of four chips, the same one during a request', () => {
    const chips = STATES.map((state) => chipOf(memberWord(state, NONE)));
    expect(chips).toEqual([
      ...['draft', 'on_this_phone', 'on_this_phone'],
      ...['sent', 'sent', 'sent', 'sent'],
    ]);
    expect(chipOf(memberWord('sending', { ...NONE, stuck: true }))).toBe('needs_attention');
    expect(new Set(chips)).toEqual(new Set(CHIPS.filter((chip) => chip !== 'needs_attention')));
  });
});
