import type { Answers, Person } from '@/services/record-store/types';

/**
 * A form definition of format 1. What each part means is in `data/reference/forms/README.md`; the
 * format is never changed (ADR-0057).
 */
export interface FormDefinition {
  readonly format: 1;
  readonly version_no: number;
  readonly based_on: number | null;
  readonly consent: {
    readonly notice_version: number;
    /** Each line is one paragraph. */
    readonly text: Label;
    readonly count_question: string;
    readonly contact_question: string;
  };
  readonly lists: { readonly sub_community: readonly SubCommunity[] };
  readonly questions: readonly Question[];
}

export interface Label {
  readonly kn: string;
  readonly en: string;
}

export interface Option extends Label {
  readonly code: string;
  /** Not offered any more. An answer that holds it keeps its label. */
  readonly retired?: true;
  readonly placeholder?: true;
}

export interface SubCommunity extends Option {
  /** After this one the family's own word is asked. */
  readonly other_text?: true;
}

export const QUESTION_TYPES = [
  'single_choice',
  'multi_choice',
  'number',
  'short_text',
  'date',
  'yes_no',
  'name',
  'mobile',
  'birth_or_age',
  'member_ref',
  'sub_community',
] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];

/** The steps of the form, in order. The place step holds no question of the definition. */
export const STEPS = ['consent', 'place', 'household', 'members', 'review'] as const;
export type Step = (typeof STEPS)[number];

/** Ask only when an earlier question has, or does not have, this option. */
export interface Condition {
  readonly question: string;
  readonly when: 'has' | 'has_not';
  readonly option: string;
}

/** Completed years, both ends included. */
export interface Ages {
  readonly min?: number;
  readonly max?: number;
}

export interface Question {
  readonly code: string;
  readonly scope: 'household' | 'member';
  /** Of a question of the household; `household` where it is not there. */
  readonly step?: Exclude<Step, 'place'>;
  readonly type: QuestionType;
  /** False for a question that the data team added. */
  readonly core: boolean;
  readonly mandatory: boolean;
  readonly ask_age?: Ages;
  readonly condition?: Condition;
  readonly label: Label;
  readonly options?: readonly Option[];
}

/**
 * What stands in the draft: `Draft` of the record store is one. A field that is being typed in may
 * hold what is not an answer yet, such as `1990-3-`; `answer-types.ts` says what comes of it.
 */
export interface Given {
  readonly answers: Answers;
  readonly persons: readonly Person[];
}

/**
 * The questions of form version 1 (S06) that the form knows by name: a preset, an age or a check
 * hangs on each. A code never changes its meaning.
 */
export const CORE = {
  headName: 'head_name',
  mobile: 'mobile',
  respondent: 'respondent',
  name: 'name',
  relation: 'relation',
  gender: 'gender',
  birth: 'birth',
  livesWhere: 'lives_where',
} as const;
export const HEAD = 'head';
