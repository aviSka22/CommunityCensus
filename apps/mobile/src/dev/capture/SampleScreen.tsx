import { RecordSummary } from '@/design-system/components/records/RecordSummary';
import { MainButton } from '@/design-system/components/actions/buttons';
import { TabBar } from '@/design-system/components/structure/TabBar';
import { TopBar } from '@/design-system/components/structure/TopBar';
import { ScreenStates } from '@/design-system/states/ScreenStates';
import { useLanguage } from '@/i18n';

import { nothing } from '../gallery/Example';
import { heads, nameOf, referenceOf } from '../gallery/family';
import { SAMPLE_TABS } from '../gallery/pages/Structure';

/** A screen as the real ones will be: it shows how a screen declares its states. */
export function SampleScreen() {
  const language = useLanguage();
  return (
    <ScreenStates
      state="ready"
      offline={false}
      empty={{
        words: 'gallery.sample_empty',
        action: { words: 'gallery.sample_action', onPress: nothing },
      }}
      error={{ what: 'gallery.sample_error', onRetry: nothing }}
      top={<TopBar title="gallery.sample" onBack={nothing} />}
      action={<MainButton words="gallery.sample_action" icon="add" onPress={nothing} />}
      tabs={<TabBar tabs={SAMPLE_TABS} selected="entries" onSelect={nothing} />}
      testID="sample"
    >
      {heads.map((head, at) => (
        <RecordSummary
          key={head.en}
          reference={referenceOf(at)}
          familyHead={nameOf(head, language)}
          place="gallery.place"
          status="onThisPhone"
          onPress={nothing}
        />
      ))}
    </ScreenStates>
  );
}
