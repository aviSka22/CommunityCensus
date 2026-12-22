import { useState } from 'react';

import {
  MainButton,
  SecondaryButton,
  TextButton,
  WarningButton,
} from '@/design-system/components/actions/buttons';
import { RiskyActionSheet } from '@/design-system/components/actions/RiskyActionSheet';

import { Example, nothing } from '../Example';

export function ActionsPage() {
  return (
    <>
      <Example name="MainButton">
        <MainButton words="gallery.save_draft" icon="done" onPress={nothing} />
        <MainButton words="gallery.saving" busy onPress={nothing} />
        <MainButton words="gallery.save_draft" disabled onPress={nothing} />
        <MainButton words="gallery.long" onPress={nothing} />
      </Example>
      <Example name="SecondaryButton">
        <SecondaryButton words="gallery.sample_action" icon="add" onPress={nothing} />
        <SecondaryButton words="gallery.saving" busy onPress={nothing} />
        <SecondaryButton words="gallery.sample_action" disabled onPress={nothing} />
      </Example>
      <Example name="TextButton">
        <TextButton words="common.help" icon="help" onPress={nothing} />
        <TextButton words="glossary.change" onPress={nothing} />
      </Example>
      <Example name="WarningButton">
        <WarningButton words="gallery.remove" onPress={nothing} />
        <WarningButton words="gallery.remove" busy onPress={nothing} />
      </Example>
    </>
  );
}

export function RiskyPage() {
  const [open, setOpen] = useState(true);
  return (
    <Example name="RiskyActionSheet">
      <WarningButton words="gallery.remove" onPress={() => setOpen(true)} testID="open-risky" />
      <RiskyActionSheet
        open={open}
        title="gallery.remove_question"
        changes={['gallery.change_entries', 'gallery.change_kept']}
        reasons={[
          { id: 'moved', words: 'gallery.reason_moved' },
          { id: 'time', words: 'gallery.reason_time' },
        ]}
        confirm="gallery.remove"
        onConfirm={() => setOpen(false)}
        onClose={() => setOpen(false)}
      />
    </Example>
  );
}
