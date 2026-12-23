import type { Answer } from '@/services/record-store/types';

import { chosenIn } from './answer-types';
import type { Condition } from './types';

/**
 * Whether a condition holds, by the answer of the question that it names. `has_not` is the plain
 * opposite of `has`: it also holds where there is no answer. A retired option counts like another.
 */
export const holds = ({ when, option }: Condition, answer: Answer | undefined): boolean =>
  chosenIn(answer).includes(option) === (when === 'has');
