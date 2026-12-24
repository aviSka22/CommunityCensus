import { useState } from 'react';

import { AppText } from '@/design-system/base/AppText';
import { MainButton, SecondaryButton } from '@/design-system/components/actions/buttons';
import { Banner } from '@/design-system/components/feedback/Banner';
import {
  RecordComparison,
  type ComparedLine,
} from '@/design-system/components/records/RecordComparison';
import { ScreenStates } from '@/design-system/states/ScreenStates';
import { useFormat, useLanguage, type Words } from '@/i18n';
import type { Alike, CollectionState } from '@/services/collection';
import { headNameIn } from '@/services/duplicates/household-key';
import { CORE, mobileIn } from '@/services/form-engine';
import { placeOf } from '@/services/places/place';

import { DiscardQuestion } from './Drafts';
import { aroundStep, type PageProps } from './StepPage';

const UNREAD = { what: 'duplicate.unread', keptSafe: 'duplicate.unread_safe' } as const;

/** This household first, and below it those that may be the same family. */
function Households({ form, others }: { form: CollectionState; others: Alike['onPhone'] }) {
  const language = useLanguage();
  const format = useFormat();
  const found = others ?? [];
  const all = [
    {
      isDraft: true,
      headName: headNameIn(form),
      mobile: mobileIn(form.answers[CORE.mobile]),
      village: placeOf(form.place) === null ? null : (form.place?.names ?? null),
    },
    ...found,
  ];
  const line = (
    what: (typeof found)[number]['differs'][number],
    question: Words,
    answerOf: (one: (typeof all)[number]) => Words | null,
  ): ComparedLine => ({
    ...{ id: what, question, answers: all.map(answerOf) },
    differs: found.flatMap(({ differs }, at) => (differs.includes(what) ? [at + 1] : [])),
  });
  const said = (answer: string | null | undefined, none: Words): Words =>
    answer === null || answer === undefined ? none : { text: answer };
  return (
    <RecordComparison
      titles={[
        'duplicate.this_household',
        ...found.map(({ reference }): Words =>
          reference === null
            ? 'glossary.draft'
            : { key: 'duplicate.household', values: { reference } },
        ),
      ]}
      lines={[
        line('headName', 'glossary.family_head', (one) => said(one.headName, 'drafts.no_name')),
        // One whose details are gone from this phone has no such line: the family did answer.
        line('mobile', 'glossary.mobile_number', (one) =>
          !one.isDraft && one.mobile === null ? null : said(one.mobile, 'glossary.not_answered'),
        ),
        line('village', 'place.village_or_ward', (one) =>
          said(one.village?.[language], 'glossary.not_answered'),
        ),
        {
          ...{ id: 'date', question: 'duplicate.date', differs: [] },
          answers: [null, ...found.map(({ at }) => ({ text: format.date(new Date(at)) }))],
        },
      ]}
    />
  );
}

/** What was found stands beside this household, and the member says whether it is the same family. */
export function PossibleDuplicateView(props: PageProps<'passDuplicate' | 'discardDuplicate'>) {
  const { form, flow } = props;
  const { alike } = form;
  const language = useLanguage();
  const format = useFormat();
  const [isAsked, setAsked] = useState(false);
  const around = aroundStep(props);
  const isUnread = alike !== null && alike.onPhone === null;
  const isEmpty = isUnread && alike.counted === null;
  const state = around.state !== 'ready' || alike !== null ? around.state : 'loading';
  const goOn = () => void flow.passDuplicate();

  function countedWords({ taluk, date }: NonNullable<Alike['counted']>): Words {
    const day = format.calendarDate(date);
    return taluk === null
      ? { key: 'duplicate.counted', values: { date: day } }
      : { key: 'duplicate.counted_in', values: { taluk: taluk[language], date: day } };
  }
  return (
    <>
      <ScreenStates
        {...around}
        state={state === 'ready' && isEmpty ? 'error' : state}
        error={around.error ?? { ...UNREAD, leadsOn: 'common.continue', onRetry: goOn }}
        loadingRows={2}
        action={
          state !== 'ready' || isEmpty ? undefined : (
            <>
              <MainButton words="duplicate.another" onPress={goOn} testID="another-family" />
              {alike?.canDiscard === true ? (
                <SecondaryButton
                  words="duplicate.same"
                  onPress={() => setAsked(true)}
                  testID="same-family"
                />
              ) : null}
            </>
          )
        }
        testID="possible-duplicate"
      >
        <AppText words="duplicate.title" role="title" header />
        {alike?.counted ? (
          <Banner kind="information" words={countedWords(alike.counted)} testID="counted" />
        ) : null}
        {isUnread ? (
          <Banner kind="waiting" words={UNREAD.what} detail={UNREAD.keptSafe} testID="unread" />
        ) : null}
        <Households form={form} others={alike?.onPhone ?? null} />
      </ScreenStates>
      {isAsked ? (
        <DiscardQuestion
          name={{ text: headNameIn(form) ?? '' }}
          onDiscard={() => {
            setAsked(false);
            void flow.discardDuplicate();
          }}
          onKeep={() => setAsked(false)}
        />
      ) : null}
    </>
  );
}
