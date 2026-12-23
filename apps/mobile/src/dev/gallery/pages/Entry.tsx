import { DateField } from '@/design-system/components/entry/DateField';
import { DateOrAgeField, NO_DATE_OR_AGE } from '@/design-system/components/entry/DateOrAgeField';
import { NumberField } from '@/design-system/components/entry/NumberField';
import { OtpField } from '@/design-system/components/entry/OtpField';
import { PinPad } from '@/design-system/components/entry/PinPad';
import { MultiLineField, TextField } from '@/design-system/components/entry/TextField';
import { useLanguage } from '@/i18n';

import { Example, Kept, nothing } from '../Example';
import { heads, nameOf } from '../family';

export function EntryPage() {
  const language = useLanguage();
  return (
    <>
      <Example name="TextField">
        <Kept first={nameOf(heads[1], language)}>
          {(value, keep) => (
            <TextField
              label="gallery.name"
              required
              hint="gallery.name_hint"
              kind="name"
              value={value}
              onChange={keep}
              testID="name"
            />
          )}
        </Kept>
        <TextField
          label="gallery.name"
          required
          error="gallery.name_missing"
          kind="name"
          value=""
          onChange={nothing}
        />
      </Example>
      <Example name="MultiLineField">
        <Kept first="">
          {(value, keep) => (
            <MultiLineField label="gallery.note" value={value} onChange={keep} testID="note" />
          )}
        </Kept>
      </Example>
      <Example name="NumberField">
        <Kept first="42">
          {(value, keep) => (
            <NumberField
              label="gallery.house_number"
              value={value}
              onChange={keep}
              testID="house-number"
            />
          )}
        </Kept>
      </Example>
      <Example name="DateField">
        <Kept first={{ day: '8', month: '3', year: '2019' }}>
          {(value, keep) => <DateField label="gallery.moved_in" value={value} onChange={keep} />}
        </Kept>
      </Example>
      <Example name="DateOrAgeField">
        <Kept first={{ ...NO_DATE_OR_AGE, age: '67' }}>
          {(value, keep) => (
            <DateOrAgeField label="gallery.age_or_birth" required value={value} onChange={keep} />
          )}
        </Kept>
      </Example>
    </>
  );
}

export function PinPage() {
  return (
    <>
      <Example name="OtpField">
        <Kept first="1234">
          {(value, keep) => (
            <OtpField label="gallery.code" value={value} onChange={keep} testID="otp" />
          )}
        </Kept>
      </Example>
      <Example name="PinPad">
        <Kept first="12">
          {(value, keep) => (
            <PinPad
              label="gallery.pin"
              length={6}
              value={value}
              onChange={keep}
              error="gallery.pin_wrong"
            />
          )}
        </Kept>
      </Example>
    </>
  );
}
