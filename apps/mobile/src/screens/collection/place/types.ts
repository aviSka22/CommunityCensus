import type { TextKey } from '@/i18n';
import type { PlaceLists, PlaceRow } from '@/services/places/types';

/**
 * The four rows that ask where a family lives. What is chosen is one place: the rows above it are
 * filled from what it lies in, and those below it are empty.
 */
export interface PlaceRowsProps {
  readonly chosen: PlaceRow | null;
  readonly onChoose: (place: PlaceRow) => void;
  /** Why a village or ward is still wanted: the first empty row says it. */
  readonly reason: TextKey | null;
  /** Each new object brings that row to the top of the page. */
  readonly look: object | null;
  readonly lists: PlaceLists;
}
