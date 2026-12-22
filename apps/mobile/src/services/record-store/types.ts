/** The answer to one question, by the type of the question (data/reference/record-format). */
export type Answer =
  | string
  | number
  | readonly string[]
  | { readonly birth_date: string }
  | { readonly age: number }
  /** Asked and not answered. A question that was not asked has no key at all. */
  | null;
export type Answers = Readonly<Record<string, Answer>>;

export interface Person {
  readonly id: string;
  readonly answers: Answers;
}

export interface Place {
  readonly district_id: string;
  readonly taluk_id: string;
  readonly hobli_id: string;
  readonly village_id: string;
}

export type Location =
  | {
      readonly lat_ud: number;
      readonly lon_ud: number;
      readonly accuracy_m: number;
      readonly at: string;
    }
  | {
      readonly reason:
        | 'rule_off'
        | 'no_reading'
        | 'no_signal_indoors'
        | 'permission_refused'
        | 'entered_later'
        | 'met_elsewhere';
    };

export type YesOrNo = 'yes' | 'no';

/** What one revision of a household says: byte format 1, before it is written down. */
export interface RecordContent {
  readonly format: 1;
  readonly record_id: string;
  readonly rev: number;
  readonly reference: string;
  readonly form_version: number;
  readonly member_id: string;
  readonly device_id: string;
  readonly app: { readonly build: number; readonly version: string };
  readonly saved_at: string;
  readonly consent: { readonly at: string; readonly notice_version: number };
  readonly place: Place;
  readonly answers: Answers;
  readonly persons: readonly Person[];
  readonly location: Location;
  readonly flags: readonly string[];
  readonly at_home: YesOrNo;
}
