import { ChoiceRows, TickRows, type Option } from '@/design-system/components/choices/ChoiceRow';
import { ChoiceSheet } from '@/design-system/components/choices/ChoiceSheet';
import { SearchPicker, type PickerOption } from '@/design-system/components/choices/SearchPicker';
import { ShortChips } from '@/design-system/components/choices/ShortChips';
import { SwitchRow } from '@/design-system/components/choices/SwitchRow';
import { useSay } from '@/i18n';

import { Example, Kept, nothing } from '../Example';

type Day = 'monday' | 'tuesday' | 'wednesday';

const DAYS: readonly Option<Day>[] = [
  { id: 'monday', words: 'gallery.monday' },
  { id: 'tuesday', words: 'gallery.tuesday' },
  { id: 'wednesday', words: 'gallery.wednesday' },
];
const PLACES: readonly Option<'home' | 'else'>[] = [
  { id: 'home', words: 'gallery.where_home' },
  { id: 'else', words: 'gallery.where_else' },
];
const GENDERS: readonly Option<'female' | 'male' | 'other'>[] = [
  { id: 'female', words: 'gallery.female' },
  { id: 'male', words: 'gallery.male' },
  { id: 'other', words: 'gallery.other' },
];

export function ChoicesPage() {
  return (
    <>
      <Example name="ChoiceRow">
        <Kept<'home' | 'else' | null> first="home">
          {(value, keep) => (
            <ChoiceRows
              label="gallery.where"
              required
              options={PLACES}
              value={value}
              onChange={keep}
            />
          )}
        </Kept>
      </Example>
      <Example name="TickRow">
        <Kept<readonly Day[]> first={['monday']}>
          {(value, keep) => (
            <TickRows
              label="gallery.days"
              hint="gallery.days_hint"
              options={DAYS}
              value={value}
              onChange={keep}
            />
          )}
        </Kept>
      </Example>
      <Example name="ShortChips">
        <Kept<'female' | 'male' | 'other' | null> first="female">
          {(value, keep) => (
            <ShortChips label="gallery.gender" options={GENDERS} value={value} onChange={keep} />
          )}
        </Kept>
        <ShortChips
          label="gallery.gender"
          required
          error="glossary.not_answered"
          options={GENDERS}
          value={null}
          onChange={nothing}
        />
      </Example>
      <Example name="ChoiceSheet">
        <Kept<Day | null> first="tuesday">
          {(value, keep) => (
            <ChoiceSheet
              label="gallery.days"
              required
              options={DAYS}
              value={value}
              onChange={keep}
              testID="days"
            />
          )}
        </Kept>
      </Example>
      <Example name="SwitchRow">
        <Kept<boolean> first>
          {(on, keep) => (
            <SwitchRow words="gallery.alerts" detail="gallery.short" on={on} onChange={keep} />
          )}
        </Kept>
        <SwitchRow words="gallery.alerts" on={false} onChange={nothing} />
      </Example>
    </>
  );
}

const AREAS: readonly PickerOption<string>[] = Array.from({ length: 24 }, (_, at) => ({
  id: `area-${at + 1}`,
  words: { key: 'gallery.area', values: { number: String(at + 1) } },
  detail: 'gallery.place',
}));

/** Opens by a press, or at once for the pictures. */
export function PickerPage({ startOpen = false }: { startOpen?: boolean }) {
  const say = useSay();
  return (
    <Example name="SearchPicker">
      <Kept<{ chosen: Option<string> | null; typed: string }> first={{ chosen: null, typed: '' }}>
        {({ chosen, typed }, keep) => (
          <SearchPicker
            label="glossary.village"
            value={chosen}
            onChange={(option) => keep({ chosen: option, typed: '' })}
            onSearch={(text) => keep({ chosen, typed: text })}
            found={AREAS.filter(({ words }) => say(words).includes(typed.trim()))}
            recent={AREAS.slice(2, 4)}
            below="gallery.short"
            startOpen={startOpen}
            testID="picker"
          />
        )}
      </Kept>
    </Example>
  );
}

export const OpenPickerPage = () => <PickerPage startOpen />;
