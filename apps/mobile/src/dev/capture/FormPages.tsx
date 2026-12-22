import { useLanguage } from '@/i18n';
import { CORE, STEPS, type Given } from '@/services/form-engine';
import { given, person } from '@/services/form-engine/testing';

import { FormOptions } from '../form-preview/FormOptions';
import { FormPreview } from '../form-preview/FormPreview';
import { everythingAsked, formNamed } from '../form-preview/forms';
import { nothing } from '../gallery/Example';
import { nameOf, people } from '../gallery/family';

import type { CapturedScreenProps } from './screens';

/** The card of the first person stands open. Of the last one nothing is known yet. */
function useFamily(): Given {
  const language = useLanguage();
  const [head, spouse] = people;
  return given(
    { [CORE.respondent]: 'p1' },
    person('p1', {
      [CORE.name]: nameOf(head, language),
      [CORE.relation]: 'head',
      [CORE.birth]: { age: head?.age ?? 0 },
      [CORE.livesWhere]: 'here',
    }),
    person('p2', {
      [CORE.name]: nameOf(spouse, language),
      [CORE.relation]: 'spouse',
      [CORE.birth]: { age: spouse?.age ?? 0 },
    }),
    person('p3'),
  );
}

/** One step of a form with all its questions, or its lists: `form-v0001-members`. */
export function FormPreviewPage({ fixture }: CapturedScreenProps) {
  const family = useFamily();
  const end = fixture.lastIndexOf('-');
  const name = fixture.slice(0, end);
  const page = fixture.slice(end + 1);
  const definition = everythingAsked(formNamed(name));
  if (page === 'options') return <FormOptions definition={definition} />;
  return (
    <FormPreview
      name={name}
      definition={definition}
      family={family}
      startAt={STEPS.find((step) => step === page)}
      onLeave={nothing}
    />
  );
}
