import { toLatinDigits } from '@/services/text/digits';

import { AnyField, type FieldProps } from './TextField';

export interface NumberFieldProps extends FieldProps {
  readonly maxLength?: number;
}

/** Digits alone, whichever script the keyboard gives. */
export function digitsOf(typed: string): string {
  return toLatinDigits(typed).replaceAll(/\D/g, '');
}

/** The number keypad. The value is text, because a mobile number is not a quantity. */
export function NumberField({ onChange, ...field }: NumberFieldProps) {
  return (
    <AnyField
      {...field}
      keyboard="number-pad"
      onChange={(typed) => onChange(digitsOf(typed))}
      input={{ autoCorrect: false, autoComplete: 'off' }}
    />
  );
}
