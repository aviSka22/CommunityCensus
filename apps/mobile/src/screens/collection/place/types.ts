import type { PlaceLists, PlaceRow } from '@/services/places/types';

/**
 * The four rows of the Place page. What is chosen is one place: the rows above it are filled from
 * what it lies in, and those below it are empty.
 */
export interface PlaceRowsProps {
  readonly chosen: PlaceRow | null;
  readonly onChoose: (place: PlaceRow) => void;
  /** Next was pressed without a village or ward. The reason stands beside the first empty row. */
  readonly isMissing: boolean;
  readonly lists: PlaceLists;
}
