import { ChoiceRows } from '@/design-system/components/choices/ChoiceRow';
import { Questions } from '@/design-system/components/structure/Questions';
import { Screen } from '@/design-system/components/structure/Screen';
import { TopBar } from '@/design-system/components/structure/TopBar';
import { useLanguage } from '@/i18n';
import { optionsOf, type FormDefinition } from '@/services/form-engine';

import { nothing } from '../gallery/Example';

/**
 * Every list of a form at once, for the pictures: also those that stay closed until they are
 * tapped, as wide as the sheet or the page that they open in.
 */
export function FormOptions({ definition }: { definition: FormDefinition }) {
  const language = useLanguage();
  const lists = definition.questions
    .map((question) => [question, optionsOf(definition, question)] as const)
    .filter(([, options]) => options.length > 0);
  return (
    <Screen top={<TopBar title="gallery.form_options" onBack={nothing} />} testID="form-options">
      <Questions>
        {lists.map(([{ code, label }, options]) => (
          <ChoiceRows
            key={code}
            label={{ text: label[language] }}
            options={options.map((option) => ({
              id: option.code,
              words: { text: option[language] },
            }))}
            value={null}
            onChange={nothing}
          />
        ))}
      </Questions>
    </Screen>
  );
}
