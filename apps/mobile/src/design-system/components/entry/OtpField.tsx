import { AnyField, type FieldProps } from './TextField';
import { digitsOf } from './NumberField';

export const OTP_LENGTH = 6;

/** One box for all six digits, so that the phone can fill in the code from the SMS. */
export function OtpField({ onChange, ...field }: FieldProps) {
  return (
    <AnyField
      {...field}
      keyboard="number-pad"
      onChange={(typed) => onChange(digitsOf(typed).slice(0, OTP_LENGTH))}
      input={{ autoComplete: 'one-time-code', textContentType: 'oneTimeCode', autoCorrect: false }}
    />
  );
}
