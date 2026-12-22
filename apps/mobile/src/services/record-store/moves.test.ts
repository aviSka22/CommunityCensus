import { isAllowed, move, MoveRefused, MOVES, type State } from './moves';

const STATES: readonly State[] = [
  'draft',
  'saved',
  'sending',
  'received',
  'held',
  'secured',
  'trimmed',
];
const PAIRS = [null, ...STATES].flatMap((from) => STATES.map((to) => [from, to] as const));

describe('the move table', () => {
  it('names each of its 14 moves once', () => {
    expect(MOVES).toHaveLength(14);
    expect(PAIRS.filter(([from, to]) => isAllowed(from, to))).toHaveLength(14);
  });

  it('never lets a household leave the phone before the server has secured it', () => {
    expect(PAIRS.filter(([from, to]) => to === 'trimmed' && isAllowed(from, to))).toEqual([
      ['secured', 'trimmed'],
    ]);
    expect(STATES.filter((to) => isAllowed('trimmed', to))).toEqual([]);
  });

  it('makes a draft, saves it and sends it, and refuses every other move so far', () => {
    const made = PAIRS.filter(([from, to]) => {
      try {
        return move(from, to) === to;
      } catch (error) {
        expect(error).toBeInstanceOf(MoveRefused);
        return false;
      }
    });
    expect(made).toEqual([
      [null, 'draft'],
      ['draft', 'saved'],
      ['saved', 'sending'],
      ['sending', 'saved'],
      ['sending', 'received'],
      ['sending', 'held'],
    ]);
  });
});
