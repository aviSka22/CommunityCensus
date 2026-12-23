import { useState } from 'react';
import { View } from 'react-native';

import { AppText } from '@/design-system/base/AppText';
import {
  MainButton,
  SecondaryButton,
  TextButton,
  WarningButton,
} from '@/design-system/components/actions/buttons';
import { StatusPill } from '@/design-system/components/feedback/StatusPill';
import { PhotoOrInitials } from '@/design-system/components/people/PhotoOrInitials';
import { AppMark } from '@/design-system/components/structure/AppMark';
import { BottomSheet } from '@/design-system/components/structure/BottomSheet';
import { Card } from '@/design-system/components/structure/Card';
import { Dialog } from '@/design-system/components/structure/Dialog';
import { InSight } from '@/design-system/components/structure/InSight';
import { ListRow } from '@/design-system/components/structure/ListRow';
import { Questions } from '@/design-system/components/structure/Questions';
import { StepHeader } from '@/design-system/components/structure/StepHeader';
import { TabBar, type Tab } from '@/design-system/components/structure/TabBar';
import { TopBar } from '@/design-system/components/structure/TopBar';
import { useLanguage } from '@/i18n';

import { Example, Kept, nothing } from '../Example';
import { heads, nameOf } from '../family';

type TabId = 'home' | 'entries' | 'team' | 'news';

export const SAMPLE_TABS: readonly Tab<TabId>[] = [
  { id: 'home', icon: 'home', words: 'glossary.tab_home' },
  { id: 'entries', icon: 'entries', words: 'glossary.tab_entries' },
  { id: 'team', icon: 'team', words: 'glossary.tab_team' },
  { id: 'news', icon: 'news', words: 'glossary.tab_news' },
];

/** The scaffold itself, `Screen`, is what this page stands in. */
export function StructurePage() {
  const language = useLanguage();
  return (
    <>
      <Example name="AppMark">
        <AppMark />
      </Example>
      <Example name="TopBar">
        <TopBar title="gallery.long" onBack={nothing} />
      </Example>
      <Example name="StepHeader">
        <StepHeader
          step={2}
          of={5}
          title="gallery.where"
          onHelp={nothing}
          status={<TextButton words="gallery.short" icon="place" onPress={nothing} />}
        />
      </Example>
      <Example name="Card">
        <Card>
          <AppText words="gallery.short" role="heading" />
          <AppText words="gallery.long" />
        </Card>
      </Example>
      <Example name="ListRow">
        <ListRow title="gallery.short" onPress={nothing} />
        <ListRow
          title="gallery.short"
          detail="gallery.place"
          leading={<PhotoOrInitials name={nameOf(heads[0], language)} />}
          onPress={nothing}
        />
        <ListRow
          title="gallery.long"
          detail="gallery.place"
          icon="place"
          extra={<StatusPill status="sent" />}
          onPress={nothing}
        />
      </Example>
      <Example name="Questions">
        <Questions>
          <AppText words="gallery.where" role="question" />
          <AppText words="gallery.days" role="question" />
        </Questions>
      </Example>
      <Example name="InSight">
        <Kept<object | null> first={null}>
          {(look, bring) => (
            <InSight look={look}>
              <SecondaryButton words="gallery.where" onPress={() => bring({})} testID="bring" />
            </InSight>
          )}
        </Kept>
      </Example>
    </>
  );
}

/** At the foot of the page above: only there does it have the full width of a phone, as in the app. */
export function StructureTabs() {
  return (
    <View testID="example-TabBar">
      <Kept<TabId> first="home">
        {(selected, select) => <TabBar tabs={SAMPLE_TABS} selected={selected} onSelect={select} />}
      </Kept>
    </View>
  );
}

export function SheetPage() {
  const [open, setOpen] = useState(true);
  return (
    <Example name="BottomSheet">
      <SecondaryButton words="picker.choose" onPress={() => setOpen(true)} testID="open-sheet" />
      <BottomSheet
        open={open}
        title="gallery.days"
        onClose={() => setOpen(false)}
        testID="sheet"
        action={<MainButton words="common.next" onPress={() => setOpen(false)} />}
      >
        <AppText words="gallery.long" />
        <ListRow title="gallery.monday" onPress={nothing} />
        <ListRow title="gallery.tuesday" onPress={nothing} />
        <ListRow title="gallery.wednesday" onPress={nothing} />
      </BottomSheet>
    </Example>
  );
}

export function DialogPage() {
  const [open, setOpen] = useState(true);
  const close = () => setOpen(false);
  return (
    <Example name="Dialog">
      <SecondaryButton words="gallery.remove" onPress={() => setOpen(true)} testID="open-dialog" />
      <Dialog
        open={open}
        title="gallery.remove_question"
        body="gallery.change_entries"
        onClose={close}
        testID="dialog"
        actions={
          <>
            <WarningButton words="gallery.remove" onPress={close} />
            <SecondaryButton words="gallery.remove_stay" onPress={close} />
          </>
        }
      />
    </Example>
  );
}
