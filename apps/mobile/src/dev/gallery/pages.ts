import type { ComponentType } from 'react';

import type { TextKey } from '@/i18n';

import { ActionsPage, RiskyPage } from './pages/Actions';
import { ChoicesPage, OpenPickerPage } from './pages/Choices';
import { EntryPage, PinPage } from './pages/Entry';
import { FeedbackPage } from './pages/Feedback';
import { FormatsPage, LayoutPage } from './pages/FormatsAndLayout';
import { QuestionPage, SoftChecksPage } from './pages/Forms';
import { FoundationsPage } from './pages/Foundations';
import { MapPage, PeoplePage } from './pages/PeopleAndMap';
import { RecordsPage } from './pages/Records';
import { StatesPage } from './pages/States';
import { DialogPage, SheetPage, StructurePage, StructureTabs } from './pages/Structure';

export interface GalleryPage {
  readonly title: TextKey;
  readonly Content: ComponentType;
  /** Stands at the foot of the page, over the full width of the phone. */
  readonly Tabs?: ComponentType;
}

/** Every page of the gallery. A new page also gets its line in `e2e/screens/pages.ts`. */
export const GALLERY = {
  foundations: { title: 'gallery.page_foundations', Content: FoundationsPage },
  structure: { title: 'gallery.page_structure', Content: StructurePage, Tabs: StructureTabs },
  sheet: { title: 'gallery.page_sheet', Content: SheetPage },
  dialog: { title: 'gallery.page_dialog', Content: DialogPage },
  actions: { title: 'gallery.page_actions', Content: ActionsPage },
  risky: { title: 'gallery.page_risky', Content: RiskyPage },
  choices: { title: 'gallery.page_choices', Content: ChoicesPage },
  picker: { title: 'gallery.page_picker', Content: OpenPickerPage },
  entry: { title: 'gallery.page_entry', Content: EntryPage },
  pin: { title: 'gallery.page_pin', Content: PinPage },
  question: { title: 'gallery.page_question', Content: QuestionPage },
  soft_checks: { title: 'gallery.page_soft_checks', Content: SoftChecksPage },
  feedback: { title: 'gallery.page_feedback', Content: FeedbackPage },
  records: { title: 'gallery.page_records', Content: RecordsPage },
  people: { title: 'gallery.page_people', Content: PeoplePage },
  map: { title: 'gallery.page_map', Content: MapPage },
  states: { title: 'gallery.page_states', Content: StatesPage },
  formats: { title: 'gallery.page_formats', Content: FormatsPage },
  layout: { title: 'gallery.page_layout', Content: LayoutPage },
} as const satisfies Readonly<Record<string, GalleryPage>>;

export type GalleryPageId = keyof typeof GALLERY;

export const isGalleryPage = (id: string): id is GalleryPageId => Object.hasOwn(GALLERY, id);
