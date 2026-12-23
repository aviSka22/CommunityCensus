import { AnnouncementsView } from '@/screens/announcements/Announcements';
import { EntriesView } from '@/screens/entries/Entries';

import { nothing } from '../gallery/Example';

export function EntriesPage() {
  return <EntriesView offline={false} onAdd={nothing} />;
}

export function AnnouncementsPage() {
  return <AnnouncementsView offline={false} />;
}
