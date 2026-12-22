import { useState } from 'react';

import { SecondaryButton } from '@/design-system/components/actions/buttons';
import { Questions } from '@/design-system/components/structure/Questions';
import { QuestionField } from '@/design-system/form/QuestionField';
import { SoftCheckSheet } from '@/design-system/form/SoftCheckSheet';
import { useLanguage, type TextKey } from '@/i18n';
import { checkAll, type HardCode } from '@/services/form-engine';
import {
  ALL_TYPES,
  FAMILY,
  person,
  question,
  TODAY,
  VERSION_1,
} from '@/services/form-engine/testing';
import type { Answer } from '@/services/record-store/types';

import { Example, Kept, nothing } from '../Example';
import { heads, nameOf } from '../family';

/** Every hard check beside a question that it can be raised at. */
const WRONG: Readonly<Record<HardCode, readonly [string, Answer]>> = {
  mandatory_missing: ['q002', null],
  no_head: ['relation', null],
  mobile_not_ten_digits: ['mobile', '01234'],
  not_a_number: ['q003', 'x'],
  not_a_date: ['q005', '2019-3-'],
  date_in_future: ['q005', '2030-1-1'],
  age_over_120: ['birth', { age: 130 }],
};

export function QuestionPage() {
  return (
    <Example name="QuestionField">
      <Questions>
        {Object.entries(WRONG).map(([check, [code, first]]) => (
          <Kept key={check} first={first}>
            {(answer, keep) => (
              <QuestionField
                definition={ALL_TYPES}
                question={question(ALL_TYPES, code)}
                answer={answer}
                problem={`check.hard.${check}` as TextKey}
                onChoose={keep}
                onType={keep}
                onLeave={nothing}
              />
            )}
          </Kept>
        ))}
      </Questions>
    </Example>
  );
}

/** A family of 16, whose head is a child, with one name twice and a mobile number seen before. */
export function SoftChecksPage() {
  const language = useLanguage();
  const [open, setOpen] = useState(true);
  const [head, ...others] = Array.from({ length: 16 }, (_, at) => person(`p${at + 1}`));
  const name = nameOf(heads[0], language);
  const family = {
    ...FAMILY,
    persons: [
      person('p1', { name, relation: 'head', birth: { age: 12 } }),
      person('p2', { name }),
      ...others.slice(1),
    ],
  };
  const { soft } = checkAll(VERSION_1, family, TODAY, () => true);
  const close = () => setOpen(false);
  return (
    <Example name="SoftCheckSheet">
      <SecondaryButton
        words="form.please_check"
        onPress={() => setOpen(true)}
        testID="open-soft-checks"
      />
      <SoftCheckSheet problems={open ? soft : []} onPass={close} onClose={close} />
    </Example>
  );
}
