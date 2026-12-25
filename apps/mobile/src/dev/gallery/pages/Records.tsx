import { ShortChips } from '@/design-system/components/choices/ShortChips';
import { MemberCard } from '@/design-system/components/records/MemberCard';
import { RecordComparison } from '@/design-system/components/records/RecordComparison';
import {
  RecordSummary,
  type RecordSummaryProps,
} from '@/design-system/components/records/RecordSummary';
import { ReviewRow } from '@/design-system/components/records/ReviewRow';
import { StateChips } from '@/design-system/components/records/StateChips';
import type { Status } from '@/design-system/components/feedback/StatusPill';
import { useLanguage, type Words } from '@/i18n';

import { Example, Kept, nothing } from '../Example';
import { heads, nameOf, people, referenceOf, relationOf } from '../family';

const RECORDS: readonly Pick<RecordSummaryProps, 'status' | 'statusDetail' | 'mark'>[] = [
  { status: 'draft', mark: { icon: 'waiting', words: 'gallery.short', tone: 'waiting' } },
  { status: 'onThisPhone', statusDetail: 'glossary.sending_now' },
  { status: 'sent', statusDetail: 'glossary.with_your_leader' },
  { status: 'needsAttention', statusDetail: 'gallery.fix_mobile' },
];

export function RecordsPage() {
  const language = useLanguage();
  const [first, second] = heads;
  const age = (years: number | undefined): Words => ({
    key: 'gallery.age',
    values: { age: String(years ?? '') },
  });
  return (
    <>
      <Example name="ReviewRow">
        <ReviewRow
          question="glossary.family_head"
          answer={{ text: nameOf(first, language) }}
          onChange={nothing}
        />
        <ReviewRow question="gallery.where" answer="glossary.not_answered" onChange={nothing} />
        <ReviewRow question="glossary.village" answer="gallery.place" />
      </Example>
      <Example name="MemberCard">
        <Kept first={1}>
          {(open, keep) =>
            people.slice(0, 2).map((person, at) => (
              <MemberCard
                key={person.en}
                summary={[{ text: nameOf(person, language) }, relationOf(person), age(person.age)]}
                open={open === at}
                complete={at === 0}
                onToggle={() => keep(open === at ? -1 : at)}
                testID={`person-${at + 1}`}
              >
                <ShortChips
                  label="gallery.gender"
                  options={[
                    { id: 'female', words: 'gallery.female' },
                    { id: 'male', words: 'gallery.male' },
                  ]}
                  value={null}
                  onChange={nothing}
                />
              </MemberCard>
            ))
          }
        </Kept>
      </Example>
      <Example name="RecordSummary">
        {RECORDS.map((record, at) => (
          <RecordSummary
            key={record.status}
            {...record}
            title={{ text: nameOf(heads[at % heads.length], language) }}
            lines={['gallery.place', { text: referenceOf(at) }]}
            onPress={at === 3 ? undefined : nothing}
          />
        ))}
      </Example>
      <Example name="StateChips">
        <Kept<Status | null> first="sent">
          {(chosen, keep) => (
            <StateChips
              counts={{ draft: 2, onThisPhone: 38, sent: 1204, needsAttention: 0 }}
              chosen={chosen}
              onChoose={keep}
            />
          )}
        </Kept>
      </Example>
      <Example name="RecordComparison">
        <RecordComparison
          titles={[{ text: referenceOf(0) }, { text: referenceOf(1) }]}
          lines={[
            {
              id: 'head',
              question: 'glossary.family_head',
              answers: [{ text: nameOf(first, language) }, { text: nameOf(second, language) }],
              differs: [0, 1],
            },
            {
              id: 'place',
              question: 'glossary.village',
              answers: ['gallery.place', 'gallery.place'],
              differs: [],
            },
          ]}
        />
      </Example>
    </>
  );
}
