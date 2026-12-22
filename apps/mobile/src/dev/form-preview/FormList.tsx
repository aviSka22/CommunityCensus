import { useState } from 'react';

import { ChoiceRows } from '@/design-system/components/choices/ChoiceRow';
import { ListRow } from '@/design-system/components/structure/ListRow';
import { Screen } from '@/design-system/components/structure/Screen';
import { TopBar } from '@/design-system/components/structure/TopBar';
import type { Given } from '@/services/form-engine';
import { given, TWELVE } from '@/services/form-engine/testing';

import { AppearanceBar } from '../gallery/AppearanceBar';

import { formNames } from './forms';

export type FamilyName = 'nobody' | 'twelve';
export const FAMILIES: Readonly<Record<FamilyName, Given>> = {
  nobody: given({}),
  twelve: TWELVE,
};

export interface FormListProps {
  readonly onOpen: (form: string, family: FamilyName) => void;
  readonly onBack: () => void;
}

/** The forms that this build holds, and the family that one begins with. */
export function FormList({ onOpen, onBack }: FormListProps) {
  const [family, setFamily] = useState<FamilyName>('nobody');
  return (
    <Screen
      top={<TopBar title="gallery.form_preview" onBack={onBack} trailing={<AppearanceBar />} />}
      testID="form-list"
    >
      <ChoiceRows
        label="gallery.form_who"
        options={[
          { id: 'nobody', words: 'gallery.form_empty' },
          { id: 'twelve', words: 'gallery.form_twelve' },
        ]}
        value={family}
        onChange={setFamily}
      />
      {formNames.map((name) => (
        <ListRow
          key={name}
          title={{ text: name }}
          onPress={() => onOpen(name, family)}
          testID={`open-${name}`}
        />
      ))}
    </Screen>
  );
}
