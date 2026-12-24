import type { ComponentType } from 'react';

import { GalleryPageScreen } from '../gallery/GalleryScreen';
import { nothing } from '../gallery/Example';
import { GALLERY, type GalleryPageId } from '../gallery/pages';

import {
  AddedPage,
  ConsentPage,
  DeclinedPage,
  DraftsPage,
  HouseholdPage,
  LowSpacePage,
  MeetingPage,
  MembersPage,
  PlacePage,
  PossibleDuplicatePage,
  RespondentPage,
  ReviewPage,
  SavedPage,
} from './CollectionPages';
import {
  EncryptionGatePage,
  MobileNumberPage,
  NotInvitedPage,
  OtpPage,
  WelcomePage,
} from './EntryPages';
import { EntriesPage, RecordPage } from './EntriesPages';
import { FormPreviewPage } from './FormPages';
import { LocationStatusPage, WhyLocationPage } from './LocationPages';
import { AppLockPage, ConfirmPage, SetPinPage, UnlockPage } from './LockPages';
import { PlacePickerPage } from './PlacePages';
import { HomePage, SyncDetailsPage, UpdatePage } from './HomePages';
import { PlantedFaults } from './PlantedFaults';
import { SampleScreen } from './SampleScreen';
import { AnnouncementsPage, LanguagePage, SettingsPage, ThemeTextSizePage } from './ShellPages';

/** What a page shows its content from: a name that only the screen itself understands. */
export interface CapturedScreenProps {
  readonly fixture: string;
}

const galleryScreens = Object.fromEntries(
  (Object.keys(GALLERY) as GalleryPageId[]).map((page) => [
    `gallery-${page}`,
    function GalleryPageForCapture() {
      return <GalleryPageScreen page={page} onBack={nothing} />;
    },
  ]),
);

/**
 * Every screen that the harness can open. A stage that adds a screen adds it here, with made-up
 * content for each fixture, and lists its pages in `e2e/screens/pages.ts`.
 */
export const SCREENS: Readonly<Record<string, ComponentType<CapturedScreenProps>>> = {
  ...galleryScreens,
  'encryption-gate': EncryptionGatePage,
  welcome: WelcomePage,
  mobile: MobileNumberPage,
  otp: OtpPage,
  'not-invited': NotInvitedPage,
  home: HomePage,
  'why-location': WhyLocationPage,
  'sync-details': SyncDetailsPage,
  update: UpdatePage,
  meeting: MeetingPage,
  consent: ConsentPage,
  declined: DeclinedPage,
  drafts: DraftsPage,
  place: PlacePage,
  'place-picker': PlacePickerPage,
  'location-status': LocationStatusPage,
  household: HouseholdPage,
  'possible-duplicate': PossibleDuplicatePage,
  added: AddedPage,
  members: MembersPage,
  respondent: RespondentPage,
  review: ReviewPage,
  saved: SavedPage,
  'low-space': LowSpacePage,
  entries: EntriesPage,
  record: RecordPage,
  announcements: AnnouncementsPage,
  settings: SettingsPage,
  language: LanguagePage,
  'theme-text-size': ThemeTextSizePage,
  unlock: UnlockPage,
  'set-pin': SetPinPage,
  'app-lock': AppLockPage,
  confirm: ConfirmPage,
  'form-preview': FormPreviewPage,
  sample: SampleScreen,
  planted: PlantedFaults,
};
